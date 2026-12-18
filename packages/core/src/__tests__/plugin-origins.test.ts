import { describe, expect, it } from "vitest";
import { applyPlugins, definePlugin, extractFunctionRefs, getFunctionOrigin } from "../index.js";
import type { DyrectedConfig, PluginDefinition } from "../index.js";

function plugin(name: string, config: PluginDefinition["config"], options: Record<string, unknown> = {}) {
  return definePlugin<Record<string, unknown>>(() => ({ name, pluginApi: 1, config }))(options);
}

const appHook = () => ({ tag: "app" });
const orders = () => ({
  slug: "orders",
  labels: { singular: "Order", plural: "Orders" },
  fields: [{ name: "total", type: "number" as const, label: "Total" }],
  hooks: { beforeChange: [appHook] },
});
const app = (plugins: any[]): DyrectedConfig => applyPlugins({ collections: [orders()], globals: [], plugins });

describe("function origins", () => {
  it("attributes a hook a plugin adds to the app's own collection to that plugin", () => {
    const audit = () => ({ tag: "audit" });
    const config = app([plugin("audit", (cfg, ctx) => ctx.compose(cfg, ctx.addHook("orders", "beforeChange", audit as any)))]);

    expect(getFunctionOrigin(audit)).toBe("audit");
    expect(getFunctionOrigin(appHook)).toBeUndefined();

    const { functions, origins } = extractFunctionRefs(config);
    expect([...origins.values()]).toEqual(["audit"]);
    const [id] = [...origins.keys()];
    expect(functions.get(id!)).toBe(audit);
  });

  it("keeps each plugin's functions apart and never claims an app function", () => {
    const first = () => {};
    const second = () => {};
    const config = app([
      plugin("one", (cfg, ctx) => ctx.compose(cfg, ctx.addTask({ name: "one:run", run: first }))),
      plugin("two", (cfg, ctx) => ctx.compose(cfg, ctx.addTask({ name: "two:run", run: second }))),
    ]);
    const { origins } = extractFunctionRefs(config);
    expect([...origins.values()].sort()).toEqual(["one", "two"]);
    expect(getFunctionOrigin(first)).toBe("one");
    expect(getFunctionOrigin(second)).toBe("two");
  });

  it("leaves a function the app writes in an override with the app", () => {
    const fromOverride = () => ({ tag: "override" });
    const addCollection = definePlugin<Record<string, unknown>>(() => ({
      name: "notes",
      pluginApi: 1,
      config: (cfg, ctx) => ctx.compose(cfg, ctx.addCollection({ slug: "notes_items", labels: { singular: "Note", plural: "Notes" }, fields: [] })),
    }));
    const config = app([
      addCollection({
        overrides: { notes_items: (c: any) => ({ ...c, hooks: { beforeChange: [fromOverride] } }) },
      }),
    ]);
    const { functions, origins } = extractFunctionRefs(config);
    expect([...functions.values()]).toContain(fromOverride);
    expect(getFunctionOrigin(fromOverride)).toBeUndefined();
    for (const id of origins.keys()) expect(functions.get(id)).not.toBe(fromOverride);
  });

  it("lists nothing for a config without plugins", () => {
    const { origins } = extractFunctionRefs({ collections: [orders()], globals: [] });
    expect(origins.size).toBe(0);
  });
});
