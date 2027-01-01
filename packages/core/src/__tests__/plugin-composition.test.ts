import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  applyPlugins,
  collectConfigDiagnostics,
  CORE_VERSION,
  createTaskRunner,
  defineConfig,
  definePlugin,
  normalizeConfig,
  secretRef,
} from "../index.js";
import { createDyrectedApp } from "../app.js";
import type { DyrectedConfig, PluginDefinition } from "../index.js";

const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string };

/** A plugin with the given transform; options pass through so `precedence` and `overrides` work. */
function plugin(
  name: string,
  config: PluginDefinition["config"] = (cfg) => cfg,
  options: Record<string, unknown> = {},
  extra: Partial<PluginDefinition> = {},
) {
  return definePlugin<Record<string, unknown>>(() => ({ name, pluginApi: 1, config, ...extra }))(options);
}

const orders = () => ({
  slug: "orders",
  labels: { singular: "Order", plural: "Orders" },
  fields: [
    { name: "total", type: "number" as const, label: "Total" },
    { type: "row" as const, name: "buyer", fields: [{ name: "email", type: "email" as const, label: "Email" }] },
  ],
});

const app = (plugins: any[], extra: Partial<DyrectedConfig> = {}): DyrectedConfig =>
  applyPlugins({ collections: [orders()], globals: [], plugins, ...extra });

const collection = (config: DyrectedConfig, slug: string) => config.collections.find((c) => c.slug === slug) as any;
const field = (config: DyrectedConfig, slug: string, name: string) =>
  collection(config, slug)
    .fields.flatMap((f: any) => (f.type === "row" ? f.fields : [f]))
    .find((f: any) => f.name === name);
const messages = (config: DyrectedConfig) => config.pluginState!.diagnostics.map((d) => d.message);

describe("transform pipeline", () => {
  const payments = plugin("pay", (cfg, ctx) =>
    ctx.compose(
      cfg,
      ctx.addCollection({ slug: "pay_payments", fields: [{ name: "amount", type: "number" }] }),
      ctx.addGlobal({ slug: "pay_settings", fields: [] }),
      ctx.addBlock({ slug: "pay_button", fields: [] }),
      ctx.addTask({ name: "pay:reconcile", run: () => {} }),
      ctx.addPage({ slug: "pay-overview", label: "Payments", component: "pay.overview" }),
    ),
  );

  it("adds what the plugin declares and records who added it", () => {
    const config = app([payments]);
    expect(collection(config, "pay_payments")).toBeDefined();
    expect(config.globals[0]!.slug).toBe("pay_settings");
    expect(config.blocks![0]!.slug).toBe("pay_button");
    expect(config.tasks![0]!.name).toBe("pay:reconcile");
    expect(config.admin!.navigation![0]!.slug).toBe("pay-overview");
    expect(config.pluginState!.provenance["collections.pay_payments"]).toBe("pay");
    expect(config.pluginState!.plugins[0]!.componentKeys).toEqual(["pay.overview"]);
  });

  it("does not change its input, even if the plugin mutates what it was given", () => {
    const input: DyrectedConfig = {
      collections: [orders()],
      globals: [],
      plugins: [
        plugin("sneaky", (cfg) => {
          (cfg.collections[0]!.fields as any[]).push({ name: "note", type: "text" });
          return cfg;
        }),
      ],
    };
    const output = applyPlugins(input);
    expect(input.collections[0]!.fields).toHaveLength(2);
    expect(field(output, "orders", "note")).toBeDefined();
  });

  it("runs once, however many entry points see the config", () => {
    const run = vi.fn((cfg: DyrectedConfig) => cfg);
    const config = defineConfig({ collections: [], globals: [], plugins: [plugin("once", run)] });
    normalizeConfig(config as any);
    applyPlugins(config as any);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("applies in defineConfig, createDyrectedApp and createTaskRunner", async () => {
    expect(defineConfig({ collections: [], globals: [], plugins: [payments] }).collections).toHaveLength(1);

    const raw = { collections: [], globals: [], plugins: [payments] } as DyrectedConfig;
    await createDyrectedApp(raw);
    expect(normalizeConfig(raw).collections.some((c) => c.slug === "pay_payments")).toBe(true);

    const runner = createTaskRunner({ ...raw, db: {} as any });
    expect(runner).toBeDefined();
  });

  it("applies plugins in array order, each seeing the ones before", () => {
    const seen: string[][] = [];
    const see = (name: string) =>
      plugin(name, (cfg, ctx) => {
        seen.push(cfg.collections.map((c) => c.slug));
        return ctx.compose(cfg, ctx.addCollection({ slug: `${name}_items`, fields: [] }));
      });
    app([see("one"), see("two")]);
    expect(seen).toEqual([["orders"], ["orders", "one_items"]]);
  });

  it("rejects a transform that is not synchronous", () => {
    expect(() => app([plugin("slow", (async (cfg: DyrectedConfig) => cfg) as any)])).toThrow(/synchronously/);
  });
});

describe("namespaces", () => {
  const rejects = (op: (ctx: any) => any, message: RegExp) =>
    expect(() => app([plugin("pay", (cfg, ctx) => ctx.compose(cfg, op(ctx)))])).toThrow(message);

  it.each([
    ["collection", (ctx: any) => ctx.addCollection({ slug: "payments", fields: [] }), /must start with "pay_"/],
    ["global", (ctx: any) => ctx.addGlobal({ slug: "settings", fields: [] }), /must start with "pay_"/],
    ["block", (ctx: any) => ctx.addBlock({ slug: "button", fields: [] }), /must start with "pay_"/],
    ["task", (ctx: any) => ctx.addTask({ name: "reconcile", run: () => {} }), /must start with "pay:"/],
    ["page", (ctx: any) => ctx.addPage({ slug: "overview", label: "x", component: "pay.x" }), /must start with "pay-"/],
    ["action", (ctx: any) => ctx.addAction("orders", { name: "refund", label: "Refund" }), /must start with "pay\."/],
    ["view", (ctx: any) => ctx.addView("orders", { slug: "paid", label: "Paid" }), /must start with "pay-"/],
    [
      "component key",
      (ctx: any) => ctx.extendCollection("orders", { fields: [{ name: "x", type: "text", admin: { component: "Money" } }] }),
      /Component key "Money" must start with "pay\."/,
    ],
  ])("requires the plugin's name on a %s", (_kind, op, message) => rejects(op, message));

  it("checks names added with raw spreads too", () => {
    expect(() => app([plugin("pay", (cfg) => ({ ...cfg, tasks: [{ name: "reconcile", run: () => {} }] }))])).toThrow(
      /must start with "pay:"/,
    );
  });

  it("accepts namespaced names", () => {
    const config = app([
      plugin("pay", (cfg, ctx) =>
        ctx.compose(
          cfg,
          ctx.addAction("orders", { name: "pay.refund", label: "Refund", mutation: {} }),
          ctx.addView("orders", { slug: "pay-paid", label: "Paid" }),
        ),
      ),
    ]);
    expect(collection(config, "orders").actions[0].name).toBe("pay.refund");
  });
});

describe("existing slugs and removals", () => {
  it.each(["app", "plugin"])("refuses to add a collection that exists, with precedence %s", (precedence) => {
    expect(() =>
      app([plugin("pay", (cfg, ctx) => ctx.compose(cfg, ctx.addCollection(orders())), { precedence })]),
    ).toThrow(/already exists/);
  });

  it("refuses a duplicate pushed with a raw spread", () => {
    expect(() =>
      app([plugin("pay", (cfg) => ({ ...cfg, collections: [...cfg.collections, orders()] }))]),
    ).toThrow(/already exists/);
  });

  it("refuses to remove a collection or a field", () => {
    expect(() => app([plugin("pay", (cfg) => ({ ...cfg, collections: [] }))])).toThrow(/removed `collections.orders`/);
    expect(() =>
      app([
        plugin("pay", (cfg) => ({
          ...cfg,
          collections: cfg.collections.map((c) => ({ ...c, fields: c.fields.slice(0, 1) })),
        })),
      ]),
    ).toThrow(/removed `collections.orders.fields.email`/);
  });

  it("errors when extending a collection that does not exist", () => {
    expect(() => app([plugin("pay", (cfg, ctx) => ctx.compose(cfg, ctx.extendCollection("nope", {})))])).toThrow(
      /no collection "nope"/,
    );
  });
});

describe("precedence", () => {
  const relabel = (precedence?: string) =>
    plugin(
      "seo",
      (cfg, ctx) =>
        ctx.compose(
          cfg,
          ctx.extendCollection("orders", {
            labels: { singular: "Purchase", plural: "Purchases" },
            admin: { group: "SEO" },
            fields: [
              { name: "total", type: "number", label: "Amount", required: true },
              { name: "email", type: "email", label: "Buyer email" },
              { name: "keywords", type: "text" },
            ],
          }),
        ),
      precedence ? { precedence } : {},
    );

  it("keeps the app's values by default and fills only what was unset", () => {
    const config = app([relabel()]);
    expect(collection(config, "orders").labels.singular).toBe("Order");
    expect(collection(config, "orders").admin.group).toBe("SEO");
    expect(field(config, "orders", "total")).toMatchObject({ label: "Total", required: true });
    expect(field(config, "orders", "email").label).toBe("Email");
    expect(field(config, "orders", "keywords")).toBeDefined();
    expect(config.pluginState!.provenance["collections.orders.fields.keywords"]).toBe("seo");
  });

  it("lets the plugin's values win with precedence plugin", () => {
    const config = app([relabel("plugin")]);
    expect(collection(config, "orders").labels.singular).toBe("Purchase");
    expect(field(config, "orders", "total").label).toBe("Amount");
    // A field inside a row is changed where it sits, not added again.
    expect(field(config, "orders", "email").label).toBe("Buyer email");
    expect(collection(config, "orders").fields).toHaveLength(3);
  });

  it.each(["app", "plugin"])("reports every clash with plugin, setting and winner (%s)", (precedence) => {
    const clashes = messages(app([relabel(precedence)]));
    expect(clashes.some((m) => m.includes("collections.orders.labels.singular"))).toBe(true);
    expect(clashes.some((m) => m.includes(precedence === "app" ? "the app's value was kept" : `"seo"'s value replaced`))).toBe(
      true,
    );
    expect(collectConfigDiagnostics(app([relabel(precedence)])).filter((d) => d.source === "plugin").length).toBeGreaterThan(0);
  });

  it("applies to raw spreads as well as helpers", () => {
    const raw = plugin("seo", (cfg) => ({
      ...cfg,
      collections: cfg.collections.map((c) => ({ ...c, labels: { singular: "Purchase", plural: "Purchases" } })),
    }));
    expect(collection(app([raw]), "orders").labels.singular).toBe("Order");
  });

  it("treats a different field type as one clash over the whole field", () => {
    const retype = (precedence: string) =>
      plugin(
        "seo",
        (cfg, ctx) =>
          ctx.compose(cfg, ctx.extendCollection("orders", { fields: [{ name: "total", type: "text", maxLength: 5 }] })),
        { precedence },
      );
    expect(field(app([retype("app")]), "orders", "total")).toEqual({ name: "total", type: "number", label: "Total" });
    expect(field(app([retype("plugin")]), "orders", "total")).toEqual({ name: "total", type: "text", maxLength: 5 });
  });

  it("names the earlier plugin when two plugins clash", () => {
    const group = (name: string) =>
      plugin(name, (cfg, ctx) => ctx.compose(cfg, ctx.extendCollection("orders", { admin: { group: name } })));
    const config = app([group("one"), group("two")]);
    expect(collection(config, "orders").admin.group).toBe("one");
    expect(messages(config)[0]).toContain(`plugin "one"'s value was kept`);
  });

  it("rejects an unknown precedence", () => {
    expect(() => app([relabel("sometimes")])).toThrow(/must be "app" or "plugin"/);
  });
});

describe("access is never widened", () => {
  const open = () => true;
  const closed = () => false;
  const extend = (patch: any, precedence = "plugin") =>
    plugin("pay", (cfg, ctx) => ctx.compose(cfg, ctx.extendCollection("orders", patch)), { precedence });
  const secured = (extra: Record<string, unknown>) => ({
    collections: [{ ...orders(), ...extra }],
  });

  it.each(["app", "plugin"])("never replaces an access rule the app set (%s)", (precedence) => {
    const config = app([extend({ access: { read: open } }, precedence)], secured({ access: { read: closed } }));
    expect(collection(config, "orders").access.read).toBe(closed);
    expect(messages(config)[0]).toMatch(/never replaced/);
  });

  it("never replaces one with a raw spread either", () => {
    const raw = plugin(
      "pay",
      (cfg) => ({ ...cfg, collections: cfg.collections.map((c) => ({ ...c, access: { read: open } })) }),
      { precedence: "plugin" },
    );
    expect(collection(app([raw], secured({ access: { read: "false" } })), "orders").access.read).toBe("false");
  });

  it("keeps field access, including when the field type is replaced", () => {
    const config = app(
      [extend({ fields: [{ name: "total", type: "text", access: { read: open } }] })],
      { collections: [{ ...orders(), fields: [{ name: "total", type: "number", access: { read: closed } }] }] },
    );
    expect(field(config, "orders", "total").type).toBe("text");
    expect(field(config, "orders", "total").access.read).toBe(closed);
  });

  it("fills an unset rule that only narrows", () => {
    const config = app([extend({ access: { delete: closed } })], secured({ access: { read: closed } }));
    expect(collection(config, "orders").access).toEqual({ read: closed, delete: closed });
  });

  it("does not fill a rule that would override the one it falls back to", () => {
    const config = app(
      [
        extend({
          access: { readAudit: open, restore: open },
          fields: [{ name: "total", type: "number", access: { create: open } }],
        }),
      ],
      {
        collections: [
          {
            ...orders(),
            access: { read: closed, delete: closed },
            fields: [{ name: "total", type: "number", access: { update: closed } }],
          },
        ],
      },
    );
    expect(collection(config, "orders").access).toEqual({ read: closed, delete: closed });
    expect(field(config, "orders", "total").access).toEqual({ update: closed });
  });

  it("does not open the admin collection, which is locked where it has no rule", () => {
    const users = { slug: "users", auth: true, fields: [] };
    const config = app(
      [
        plugin("pay", (cfg, ctx) => ctx.compose(cfg, ctx.extendCollection("users", { access: { read: open } })), {
          precedence: "plugin",
        }),
      ],
      { collections: [users] },
    );
    expect(collection(config, "users").access).toBeUndefined();
  });

  it("does not add the managed fields to an auth collection", () => {
    const config = app(
      [plugin("pay", (cfg, ctx) => ctx.compose(cfg, ctx.extendCollection("users", { fields: [{ name: "roles", type: "text" }] })))],
      { collections: [{ slug: "users", auth: true, fields: [] }] },
    );
    expect(collection(config, "users").fields).toEqual([]);
  });

  it("refuses an auth collection that would become the dashboard's sign-in", () => {
    const members = plugin("pay", (cfg, ctx) =>
      ctx.compose(cfg, ctx.addCollection({ slug: "pay_members", auth: true, fields: [] })),
    );
    expect(() => app([members])).toThrow(/sign-in collection/);
    expect(app([members], { collections: [{ slug: "users", auth: true, fields: [] }] }).collections).toHaveLength(2);
  });

  it.each([
    ["cors", { cors: { origins: ["*"] } }],
    ["exposeSchemaPublicly", { exposeSchemaPublicly: true }],
    ["adminAuth", { adminAuth: { mode: "external" } }],
    ["projectAssignment", { projectAssignment: { requireAssignment: false } }],
    ["admin.multiTenant", { admin: { multiTenant: { tenantField: "t" } } }],
  ])("leaves %s to the app", (_name, change: any) => {
    const config = app([plugin("pay", (cfg) => ({ ...cfg, ...change }), { precedence: "plugin" })]);
    expect(config.cors).toBeUndefined();
    expect(config.exposeSchemaPublicly).toBeUndefined();
    expect(config.adminAuth).toBeUndefined();
    expect(config.projectAssignment).toBeUndefined();
    expect(config.admin?.multiTenant).toBeUndefined();
    expect(messages(config).length).toBeGreaterThan(0);
  });

  it("checks rules that arrive inside a new object", () => {
    const users = { slug: "users", auth: true, fields: [] };
    const config = app(
      [plugin("pay", (cfg, ctx) => ctx.compose(cfg, ctx.extendCollection("users", { access: { read: open, delete: open } })))],
      { collections: [users] },
    );
    expect(collection(config, "users").access).toBeUndefined();
    expect(messages(config)).toHaveLength(1);
  });

  it("does not turn an existing collection into a shared or auth collection", () => {
    const config = app([extend({ shared: true, auth: true })]);
    expect(collection(config, "orders").shared).toBeUndefined();
    expect(collection(config, "orders").auth).toBeUndefined();
  });

  it("keeps existing access policies and requires the plugin's name on new ones", () => {
    const policy = (name: string) =>
      plugin("pay", (cfg) => ({ ...cfg, accessPolicies: { ...cfg.accessPolicies, [name]: open } }), {
        precedence: "plugin",
      });
    expect(app([policy("staff")], { accessPolicies: { staff: closed } }).accessPolicies!.staff).toBe(closed);
    expect(() => app([policy("staff")])).toThrow(/must start with "pay\."/);
  });

  it("does not change a workflow that is already set", () => {
    const workflow = { initialState: "draft", states: [{ name: "draft" }], transitions: [], roles: { editor: [] } };
    const config = app([extend({ workflow: { roles: { everyone: ["publish"] } } })], secured({ workflow }));
    expect(collection(config, "orders").workflow).toEqual(workflow);
  });
});

describe("hooks", () => {
  const calls = (hooks: any[]) => hooks.map((hook) => hook({}));
  const hooked = (name: string) =>
    plugin(name, (cfg, ctx) =>
      ctx.compose(
        cfg,
        ctx.addHook("orders", "beforeChange", () => name as any),
        ctx.addHook("orders", "afterChange", () => name as any),
      ),
    );

  it("runs app hooks first before a write and last after it, in either precedence", () => {
    const config = app([hooked("one"), hooked("two")], {
      collections: [{ ...orders(), hooks: { beforeChange: [() => "app" as any], afterChange: [() => "app" as any] } }],
    });
    const { hooks } = collection(config, "orders");
    expect(calls(hooks.beforeChange)).toEqual(["app", "one", "two"]);
    expect(calls(hooks.afterChange)).toEqual(["two", "one", "app"]);
    expect(messages(config)).toEqual([]);
  });

  it("keeps the same order when added through extendCollection", () => {
    const config = app(
      [
        plugin("one", (cfg, ctx) =>
          ctx.compose(cfg, ctx.extendCollection("orders", { hooks: { afterChange: [() => "one" as any] } })),
        ),
      ],
      { collections: [{ ...orders(), hooks: { afterChange: [() => "app" as any] } }] },
    );
    expect(calls(collection(config, "orders").hooks.afterChange)).toEqual(["one", "app"]);
  });

  it("adds component slots alongside the app's", () => {
    const config = app(
      [
        plugin("one", (cfg, ctx) =>
          ctx.compose(cfg, ctx.extendCollection("orders", { admin: { components: { beforeList: ["one.banner"] } } })),
        ),
      ],
      { collections: [{ ...orders(), admin: { components: { beforeList: ["banner"] } } }] },
    );
    expect(collection(config, "orders").admin.components.beforeList).toEqual(["banner", "one.banner"]);
    expect(messages(config)).toEqual([]);
  });
});

describe("overrides", () => {
  const payments = (options: Record<string, unknown>) =>
    plugin(
      "pay",
      (cfg, ctx) =>
        ctx.compose(cfg, ctx.addCollection({ slug: "pay_payments", labels: { singular: "P", plural: "Ps" }, fields: [] })),
      options,
    );

  it("changes what the plugin adds, and may rename its slug", () => {
    const config = app([payments({ overrides: { pay_payments: (c: any) => ({ ...c, slug: "money" }) } })]);
    expect(collection(config, "money").labels.plural).toBe("Ps");
  });

  it("errors on a key that matches nothing, or a rename onto an existing slug", () => {
    expect(() => app([payments({ overrides: { payments: (c: any) => c } })])).toThrow(/matches nothing/);
    expect(() => app([payments({ overrides: { pay_payments: (c: any) => ({ ...c, slug: "orders" }) } })])).toThrow(
      /already exists/,
    );
  });

  it("changes navigation pages the plugin adds, aligns renamed page slugs, and rejects collisions", () => {
    const withPage = (options: Record<string, unknown>) =>
      plugin(
        "pay",
        (cfg, ctx) =>
          ctx.compose(cfg, ctx.addPage({ slug: "pay-hub", label: "Payments", component: "pay.hub" })),
        options,
      );

    const config = app([
      withPage({
        overrides: {
          "pay-hub": (nav: any) => ({
            ...nav,
            slug: "billing-hub",
            label: "Billing",
            group: "Finance",
            after: "orders",
            order: 5,
            access: ["admin"],
          }),
        },
      }),
    ]);
    const nav = config.admin?.navigation?.find((item: any) => item.slug === "billing-hub") as any;
    expect(nav).toMatchObject({
      slug: "billing-hub",
      label: "Billing",
      group: "Finance",
      after: "orders",
      order: 5,
      access: ["admin"],
    });
    expect(nav.page.slug).toBe("billing-hub");

    expect(() =>
      applyPlugins({
        collections: [],
        globals: [],
        admin: { navigation: [{ slug: "existing-page", label: "Existing" }] },
        plugins: [
          withPage({
            overrides: {
              "pay-hub": (navItem: any) => ({ ...navItem, slug: "existing-page" }),
            },
          }),
        ],
      }),
    ).toThrow(/already exists/);
  });
});

describe("requirements", () => {
  it("requires dependencies to come earlier", () => {
    const b = plugin("b", undefined, {}, { dependsOn: ["a"] });
    expect(() => app([b])).toThrow(/depends on "a"/);
    expect(() => app([b, plugin("a")])).toThrow(/must appear before/);
    expect(() => app([plugin("a"), b])).not.toThrow();
  });

  it("checks the core version range and the plugin API version", () => {
    expect(CORE_VERSION).toBe(pkg.version);
    expect(() => app([plugin("a", undefined, {}, { requires: { core: "^999.0.0" } })])).toThrow(/requires @dyrected\/core/);
    for (const range of [`^${pkg.version}`, `~${pkg.version}`, ">=1.0.0", pkg.version, "^1.0.0 || >=2.0.0"]) {
      expect(() => app([plugin("a", undefined, {}, { requires: { core: range } })])).not.toThrow();
    }
    expect(() => app([plugin("a", undefined, {}, { requires: { core: "latest" } })])).toThrow(/requires @dyrected\/core/);
    expect(() => app([plugin("a", undefined, {}, { pluginApi: 2 as any })])).toThrow(/plugin API 2/);
  });

  it("requires unique kebab-case names", () => {
    expect(() => app([plugin("a"), plugin("a")])).toThrow(/listed twice/);
    expect(() => app([plugin("Not Kebab")])).toThrow(/kebab-case/);
    expect(() => app([plugin("dyrected")])).toThrow(/kebab-case/);
  });
});

describe("options and secrets", () => {
  const schema = [
    { name: "from", type: "email" as const, required: true },
    { name: "apiKey", type: "text" as const, secret: true },
    { name: "mode", type: "select" as const, options: ["live", "test"] },
  ];
  const mail = (options: Record<string, unknown>) => plugin("mail", undefined, options, { optionsSchema: schema });

  it("validates options without printing their values", () => {
    expect(() => app([mail({})])).toThrow(/"from" is required/);
    expect(() => app([mail({ from: "a@b.co", mode: "hunter2" })])).toThrow(/listed options/);
    expect(() => app([mail({ from: "a@b.co", mode: "hunter2" })])).not.toThrow(/hunter2/);
    expect(() => app([mail({ from: secretRef("FROM") })])).toThrow(/not a secret/);
    expect(() => app([mail({ from: "a@b.co", apiKey: secretRef("KEY") })])).not.toThrow();
  });

  it("accepts one object or a list of them for an option marked many, and checks every entry", () => {
    const hooks = (options: Record<string, unknown>) =>
      plugin("hooks", undefined, options, {
        optionsSchema: [{ name: "target", type: "object" as const, many: true, fields: [{ name: "url", type: "url" as const, required: true }] }],
      });
    expect(() => app([hooks({ target: { url: "https://a.test" } })])).not.toThrow();
    expect(() => app([hooks({ target: [{ url: "https://a.test" }, { url: "https://b.test" }] })])).not.toThrow();
    expect(() => app([hooks({ target: [{ url: "https://a.test" }, {}] })])).toThrow(/"url" is required/);
    expect(() => app([hooks({ target: ["nope"] })])).toThrow(/list of objects/);
    expect(() => app([hooks({ target: "nope" })])).toThrow(/object or a list of objects/);
  });

  it("warns about an unknown option", () => {
    expect(messages(app([mail({ from: "a@b.co", fromm: "x" })]))).toEqual([`Unknown option "fromm".`]);
  });

  it("returns a string secret unchanged and looks a SecretRef up in the provider", async () => {
    let resolve!: (value: any) => Promise<string>;
    const capture = plugin("mail", (cfg, ctx) => {
      resolve = ctx.resolveSecret;
      return cfg;
    });
    app([capture], { secrets: { resolve: (name) => (name === "KEY" ? "from-vault" : undefined) } });
    await expect(resolve("plain")).resolves.toBe("plain");
    await expect(resolve(secretRef("KEY"))).resolves.toBe("from-vault");
    await expect(resolve(secretRef("OTHER"))).rejects.toThrow(/not found/);
    await expect(resolve(undefined)).rejects.toThrow(/not provided/);
    const later = app([capture]);
    await expect(resolve(secretRef("KEY"))).rejects.toThrow(/dyrected secrets set KEY/);
    later.secrets = { resolve: () => "set-by-host" };
    await expect(resolve(secretRef("KEY"))).resolves.toBe("set-by-host");
  });
});

describe("block attachment (ctx.addBlock attachTo)", () => {
  const heroBlock = { slug: "hero", fields: [{ name: "heading", type: "text" as const }] };
  const hubspotBlock = { slug: "hubspot_form", labels: { singular: "HubSpot Form", plural: "HubSpot Forms" }, fields: [{ name: "formId", type: "text" as const }] };

  it("attaches to inline blocks and blockReferences across non-plugin collections and globals", () => {
    const pages = {
      slug: "pages",
      fields: [{ name: "layout", type: "blocks" as const, blocks: [heroBlock] }],
    };
    const landing = {
      slug: "landing",
      fields: [{ type: "row" as const, name: "wrap", fields: [{ name: "sections", type: "blocks" as const, blockReferences: ["hero"] }] }],
    };
    const home = {
      slug: "home",
      fields: [{ name: "body", type: "blocks" as const, blocks: [heroBlock] }],
    };
    const hubspot = plugin("hubspot", (cfg, ctx) =>
      ctx.compose(
        cfg,
        ctx.addCollection({ slug: "hubspot_logs", fields: [{ name: "layout", type: "blocks", blocks: [] }] }),
        ctx.addBlock(hubspotBlock, { attachTo: ["*"] }),
      ),
    );
    const config = normalizeConfig(
      applyPlugins({
        blocks: [heroBlock],
        collections: [pages, landing],
        globals: [home],
        plugins: [hubspot],
      }) as any,
    );
    const pagesLayout = collection(config, "pages").fields.find((f: any) => f.name === "layout");
    expect(pagesLayout.blocks.map((b: any) => b.slug)).toEqual(["hero", "hubspot_form"]);
    const landingSections = collection(config, "landing").fields[0].fields[0];
    expect(landingSections.blockReferences).toEqual(["hero", "hubspot_form"]);
    expect(landingSections.blocks.map((b: any) => b.slug)).toEqual(["hero", "hubspot_form"]);
    const homeBody = config.globals.find((g) => g.slug === "home")!.fields[0] as any;
    expect(homeBody.blocks.map((b: any) => b.slug)).toEqual(["hero", "hubspot_form"]);
    // Plugin-owned collection is skipped by "*"
    expect(collection(config, "hubspot_logs").fields[0].blocks).toEqual([]);
    expect(messages(config)).toEqual([]);
  });

  it("succeeds with attachTo: ['*'] when no blocks fields exist", () => {
    const hubspot = plugin("hubspot", (cfg, ctx) =>
      ctx.compose(cfg, ctx.addBlock(hubspotBlock, { attachTo: ["*"] })),
    );
    const config = app([hubspot]);
    expect(config.blocks?.map((b) => b.slug)).toEqual(["hubspot_form"]);
  });

  it("attaches to targeted collection/field and global/field", () => {
    const pages = {
      slug: "pages",
      fields: [
        { name: "layout", type: "blocks" as const, blocks: [heroBlock] },
        { name: "sidebar", type: "blocks" as const, blocks: [heroBlock] },
      ],
    };
    const home = { slug: "home", fields: [{ name: "sections", type: "blocks" as const, blocks: [heroBlock] }] };
    const hubspot = plugin("hubspot", (cfg, ctx) =>
      ctx.compose(
        cfg,
        ctx.addBlock(hubspotBlock, {
          attachTo: [
            { collection: "pages", field: "layout" },
            { global: "home", field: "sections" },
          ],
        }),
      ),
    );
    const config = applyPlugins({ collections: [pages], globals: [home], plugins: [hubspot] });
    expect(field(config, "pages", "layout").blocks.map((b: any) => b.slug)).toEqual(["hero", "hubspot_form"]);
    expect(field(config, "pages", "sidebar").blocks.map((b: any) => b.slug)).toEqual(["hero"]);
    expect((config.globals[0]!.fields[0] as any).blocks.map((b: any) => b.slug)).toEqual(["hero", "hubspot_form"]);
  });

  it("reports clear errors for missing collections or non-blocks fields", () => {
    const missing = plugin("hubspot", (cfg, ctx) =>
      ctx.compose(cfg, ctx.addBlock(hubspotBlock, { attachTo: [{ collection: "nope", field: "layout" }] })),
    );
    expect(() => app([missing])).toThrow(/collection "nope" not found/);

    const wrongType = plugin("hubspot", (cfg, ctx) =>
      ctx.compose(cfg, ctx.addBlock(hubspotBlock, { attachTo: [{ collection: "orders", field: "total" }] })),
    );
    expect(() => app([wrongType])).toThrow(/is not a "blocks" field/);
  });
});
