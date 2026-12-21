import { readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyPlugins,
  definePlugin,
  extractFunctionRefs,
  getFunctionOrigin,
  hydrateFunctionRefs,
  ValidationError,
} from "../plugins-runtime.js";

const ENTRY = resolve(__dirname, "../plugins-runtime.ts");
const BUILTINS = new Set([...builtinModules, ...builtinModules.map((name) => `node:${name}`)]);

/** Every file reachable from `file` through relative imports, with the bare specifiers each one uses. */
function walk(file: string, seen = new Map<string, string[]>()): Map<string, string[]> {
  if (seen.has(file)) return seen;
  // Type-only imports are erased when the entry is built, so they cannot pull anything in.
  const source = readFileSync(file, "utf8").replace(/\b(?:import|export)\s+type\b[^;]*?from\s*["'][^"']+["'];?/gs, "");
  const specifiers = [...source.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1]!);
  seen.set(file, specifiers);
  for (const specifier of specifiers) {
    if (!specifier.startsWith(".")) continue;
    const base = resolve(dirname(file), specifier.replace(/\.js$/, ""));
    for (const candidate of [`${base}.ts`, `${base}/index.ts`]) {
      try {
        readFileSync(candidate);
        walk(candidate, seen);
        break;
      } catch {
        // Not this candidate.
      }
    }
  }
  return seen;
}

describe("@dyrected/core/plugins", () => {
  it("reaches no Node built-in, so a sandbox without Node can load it", () => {
    const offenders = [...walk(ENTRY)].flatMap(([file, specifiers]) =>
      specifiers.filter((s) => BUILTINS.has(s)).map((s) => `${file.replace(resolve(__dirname, "..") + "/", "")} imports ${s}`),
    );
    expect(offenders).toEqual([]);
  });

  it("exports the error classes plugin handlers throw", () => {
    const error = new ValidationError("Pick another name.");
    expect(error).toMatchObject({ name: "ValidationError", statusCode: 400, message: "Pick another name." });
    expect(error).toBeInstanceOf(Error);
  });

  it("applies a plugin to a rehydrated config and re-extracts it with origins", () => {
    const appHook = () => ({ tag: "app" });
    const pluginHook = () => ({ tag: "plugin" });
    const audit = definePlugin<Record<string, unknown>>(() => ({
      name: "audit",
      pluginApi: 1,
      config: (cfg, ctx) => ctx.compose(cfg, ctx.addHook("orders", "beforeChange", pluginHook as any)),
    }));

    // A deployed config arrives as data plus functions; rehydrate it, apply the plugin, split it again.
    const base = extractFunctionRefs({
      collections: [{ slug: "orders", labels: { singular: "Order", plural: "Orders" }, fields: [], hooks: { beforeChange: [appHook] } }],
      globals: [],
    });
    const rehydrated = hydrateFunctionRefs(base.schema, (id) => base.functions.get(id)) as any;
    const applied = applyPlugins({ ...rehydrated, plugins: [audit({})] });
    const result = extractFunctionRefs(applied, { omit: ["plugins"] });

    expect(getFunctionOrigin(pluginHook)).toBe("audit");
    expect([...result.origins.values()]).toEqual(["audit"]);
    const [pluginId] = [...result.origins.keys()];
    expect(result.functions.get(pluginId!)).toBe(pluginHook);
    expect([...result.functions.values()]).toContain(appHook);
  });
});
