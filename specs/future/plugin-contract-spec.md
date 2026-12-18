# Plugin Contract Specification

**Document Version:** 0.1.0 (Draft)
**Status:** Implemented in core, CLI, Nuxt, Vue, React and `@dyrected/plugin-notifications` (branch `feat/plugin-contract`, PR #43). Open items are listed in §11.
**Scope:** `@dyrected/core` (`definePlugin`, config pipeline), `@dyrected/admin` (registry merge), `@dyrected/cli` (typegen, doctor), `@dyrected/react`, `@dyrected/vue`
**Depends on:** [Component Registry & Bridge](./custom-components-registry-spec.md) (required), [Custom Forms](./custom-document-forms-spec.md), [Custom Pages](./custom-admin-pages-spec.md), [Custom View Layouts](./custom-view-layouts-spec.md) (plugins contribute to all of them)
**Extends:** [plugin-ecosystem-and-payment-gateways-spec.md](./plugin-ecosystem-and-payment-gateways-spec.md), which defines *which* plugins exist (payments, forms, notifications, SEO). This spec defines *what a plugin is*.
**Cloud installation:** covered separately in the `dyrected-pro` repo (`specs/cloud-plugin-installation-spec.md`).

> Not to be confused with `plugin-form-builder-architecture.md`, an earlier speculative draft (`plugins/` glob, iframe-sandboxed UI, npm marketplace). This spec replaces its plugin-system section.

---

## 1. What Exists Today

`definePlugin`, the `plugins` config key, the `ctx` helpers, namespacing, ordering and `precedence` are implemented in `@dyrected/core`. Plugins are applied by `defineConfig`, `normalizeConfig` and the task runner, and by the CLI (`generate:types`, `doctor`, `sync-schema`, `build-bundle`). Everything below this section describes the contract as built; §11 lists what is done and what is not.

A plugin is the unit that packages collections, hooks, actions, tasks, views, pages and component keys so an app adopts a capability in one line.

## 2. Goals & Non-Goals

**Goals**
1. A plugin is one npm package with a small, typed contract: a **config transform** plus optional **admin components**.
2. Installing one is `npm i` plus one line in config. No manual `components={…}` wiring.
3. Plugin behavior is **the same in self-hosted and Cloud**. The contract is designed around what the Cloud bundler and isolate runtime can run.
4. Plugins compose: no collisions by construction, and a predictable way for the app to override.
5. The same plugin works in React and Vue apps.

**Non-goals**
- Sandboxing plugins in self-hosted (trusted, like any dependency). Cloud has its own model (see the Cloud spec).
- A marketplace or discovery UI.
- Replacing the app's own config. A plugin *adds to* it.

## 3. The Contract

```ts
import { definePlugin } from "@dyrected/core";

export const paystackPlugin = definePlugin<PaystackOptions>((options) => ({
  name: "paystack",                       // namespace. kebab-case, unique
  pluginApi: 1,                           // contract version
  requires: { core: "^2.19.0" },          // semver range
  dependsOn: [],                          // other plugin names that must precede

  optionsSchema: paystackOptionsFields,   // Field[]: declarative, used for validation and Cloud forms

  config(cfg, ctx) {                      // pure config transform
    return ctx.compose(cfg,
      ctx.addCollection(payments),
      ctx.addTask(reconcilePayments),
      ctx.addPage(paymentsPage),
    );
  },

  admin: () => import("./admin"),         // optional: default export is AdminComponents (namespaced keys)

  permissions: {                          // declarative. Informational self-hosted, enforced in Cloud
    egress: ["api.paystack.co"],
    collections: { write: ["paystack_payments"] },
    secrets: ["PAYSTACK_SECRET_KEY"],
  },
}));
```

Usage:

```ts
export default defineConfig({
  collections: [orders],
  plugins: [
    paystackPlugin({
      secretKey: process.env.PAYSTACK_SECRET_KEY!,
      overrides: { payments: (collection) => ({ ...collection, labels: { singular: "Payment", plural: "Payments" } }) },
    }),
  ],
});
```

### 3.1 `config(cfg, ctx)`: the transform

- **Pure and deterministic.** Same input config and options give the same output, with no I/O, network, clock or randomness. It runs at config load (self-hosted) and at deploy or install time (Cloud, where the result is cached). Purity is what makes it cacheable and safe to run in an isolate.
- Receives the config as built so far (earlier plugins already applied) and returns a new config. Do not mutate the input.
- **Use the `ctx` helpers, not raw spreads.** They enforce the rules in §4:

| Helper | Effect |
|---|---|
| `addCollection`, `addGlobal`, `addBlock` | Adds. Errors if the slug already exists. |
| `extendCollection(slug, patch)` | Deep-merges fields/hooks/access into an existing collection (for example add a field to `orders`). Marks provenance. |
| `addTask`, `addAction`, `addView`, `addPage`, `addNavigation` | Adds with namespace checks. |
| `addHook(collection, name, fn)` | Appends after existing hooks, order documented (§5). |
| `compose(cfg, ...ops)` | Applies ops in order and returns the final config. |
| `resolveSecret(value)` | See §6. |

### 3.2 `admin`: components

The package's `./admin` entry default-exports an `AdminComponents` object, the same shape as in the registry spec. The plugin names that entry with `adminEntry` (for example `"@dyrected/plugin-paystack/admin"`):

```ts
// admin.ts (React)
export default {
  fields:  { "paystack.amountField": AmountField },
  pages:   { "paystack.payments": PaymentsPage },
  forms:   { "paystack.refundForm": RefundForm },
} satisfies AdminComponents;
```

The plugin's `config` references those keys (for example `admin.component: "paystack.amountField"`, `addPage({ component: "paystack.payments" })`).

- **React or Vue.** The Admin is React. A plugin written in React works in both kinds of app with no extra work. A plugin written in Vue wraps its components with the Vue-to-React bridge (`@dyrected/vue/bridge`) and compiles them when the package is built, so the app installing it needs no Vue setup.
- **No loader in the config entry.** `adminEntry` is a package specifier, not an `import()`. An `admin: () => import("./admin")` loader still type-checks, but the config entry is imported by server code and bundlers follow dynamic imports, so Next (Turbopack) pulled the whole admin UI into the API route and failed to build. Plugins should set `adminEntry` only, and pass their admin module to `testPluginAdmin(create, { admin: () => import("../src/admin") })` in their own tests.
- **Typed keys.** The CLI's type generation runs on the *transformed* config, so plugin keys appear in the generated key union automatically.

### 3.3 Package layout

```jsonc
// package.json
{
  "name": "@dyrected/plugin-paystack",
  "exports": {
    ".":       "./dist/index.js",    // definePlugin(...): server-safe, no React/DOM imports
    "./admin": "./dist/admin.js"     // AdminComponents: no Node built-ins
  },
  "keywords": ["dyrected-plugin"],
  "dyrected": { "plugin": true, "pluginApi": 1, "core": "^2.19.0", "cloud": "compatible" }
}
```

Two entry points, and the split is a hard rule: the config entry must not import React or DOM APIs, and the admin entry must not import Node built-ins. The bundler and the Cloud compatibility check both rely on it. No separate `./server` entry is needed. Functions inside the transformed config (hooks, actions, tasks, endpoints) are extracted by the same deploy bundler that extracts the app's own functions (Cloud parity spec §3.1).

## 4. Composition Rules

### 4.1 Namespacing (enforced, not conventional)

| Thing | Rule | Example |
|---|---|---|
| Component keys | must start `<plugin>.` | `paystack.payments` |
| Task names | must start `<plugin>:` | `paystack:reconcile` |
| Plugin-owned collection slugs | must start `<plugin>_` (unless the app overrides via options) | `paystack_payments` |
| Page slugs, action names | must start `<plugin>-` / `<plugin>.` | `paystack-payments` |

Violations are config diagnostics at load. This makes plugin-vs-plugin collisions impossible, and plugin-vs-app collisions detectable.

### 4.2 Precedence for admin components

Registry merge order, later wins: **plugins (in `plugins` array order) → the app's own `components`**. A plugin cannot override another plugin's keys (namespaces). The app can override any plugin key by registering the same string. The app wins, with a dev-time notice ("`paystack.payments` overridden by app").

### 4.3 App overrides of plugin config

Two supported ways, in order of preference:
1. **`overrides` option per collection** (the convention in the example above). Plugins SHOULD accept `overrides: { [collectionSlug]: (c) => c }` for every collection they add.
2. Patch after the fact with a small post-transform in the app config. Because `plugins` run first, later app-level changes are applied on top.

`extendCollection` provenance is recorded, so diagnostics can say "field `taxId` on `orders` was added by plugin `paystack`".

### 4.4 Who wins a clash

A clash is the app and a plugin setting the same value, for example a label, an admin option or a field with the same name added through `extendCollection`. Hooks are not a clash: both run (§5).

**The app developer decides, per plugin.** Every plugin accepts a reserved `precedence` option:

```ts
plugins: [
  notificationsPlugin({ from: "hello@acme.com" }),        // default: precedence "app"
  seoPlugin({ precedence: "plugin" }),                     // this plugin's values replace the app's
]
```

| `precedence` | On a clash |
|---|---|
| `"app"` (default) | The app's value stays. The plugin only fills what the app left unset |
| `"plugin"` | The plugin's value replaces the app's |

Two rules hold in both modes:
- **Access rules already set by the app are never replaced.** Installing or configuring a plugin must not widen who can read or write data.
- Every clash is reported as a diagnostic naming the plugin, the setting and the side that won.

`precedence` is read by `definePlugin`, so plugin authors write no code for it, and `ctx` helpers enforce it. §4.1 still applies: adding a collection or global whose slug already exists is an error in both modes.

### 4.5 Ordering and dependencies

- Plugins apply in array order. `dependsOn` is validated: if `A` depends on `B`, `B` must appear earlier or config load fails with a clear message.
- `requires.core` and `pluginApi` are checked at load. Mismatch is an error, not a warning.

## 5. Hooks Contributed by Plugins

`addHook` appends: **app-defined hooks run first, then plugin hooks in plugin order** for `before*` (so the app can veto or normalize before plugins see data), and the reverse for `after*`. This is documented and covered by the conformance suite. Plugins must not rely on running before an app hook.

Hook functions may only use the standard hook context (`data`, `doc`, `user`, `db`, `req`, `context`) plus the plugin-scoped `ctx.resolveSecret` and platform services. Anything else breaks Cloud parity.

## 6. Options and Secrets

- `optionsSchema` is a `Field[]` (existing field types) describing the options. Uses: validating options at load, powering the schema-driven install form in Cloud, generating docs.
- **Secrets are read at invocation time, never at config time.** In self-hosted, `options.secretKey` is a plain string from `process.env`. In Cloud's managed install, the option value is a `SecretRef` (a name, not a value). Plugin code therefore never touches the raw option directly:

  ```ts
  handler: async ({ input }) => {
    const key = await ctx.resolveSecret(options.secretKey);   // string in self-hosted, looked up in Cloud
    …
  }
  ```

  `resolveSecret` returns a string unchanged. It is what lets the same plugin run in both places without the secret being baked into the transformed config or the bundle.
- A field in `optionsSchema` can be marked `secret: true` so UIs mask it and Cloud routes it to the secrets store.

## 7. Permissions Manifest

Declared per plugin:

```ts
permissions: {
  egress?: string[];                                        // hosts the plugin's functions may fetch
  collections?: { read?: string[]; write?: string[] };     // collections its functions touch
  secrets?: string[];                                       // secret names it reads
  endpoints?: string[];                                     // public routes it exposes (requires server API)
  adminNetwork?: string[];                                  // hosts its UI may connect to (CSP)
}
```

- **Self-hosted:** informational, plus lint warnings when the plugin's code appears to exceed it (for example a `fetch` to an undeclared host found statically). Not enforced. A self-hosted plugin is trusted like any npm dependency.
- **Cloud:** enforced by the runtime bridge. The deploy bundler tags every extracted function with its **origin** (`app` or a plugin name), and the isolate bridge applies that origin's permissions to `fetch`, `db` and secrets. See the Cloud spec.
- The manifest is shown to whoever enables the plugin. A permission *increase* between versions is surfaced as a diff.

## 8. Lifecycle

| Event | Behavior |
|---|---|
| **Enable** (add to `plugins`) | Config transform runs. New collections sync on next start/deploy. |
| **Disable / remove** | Transform stops applying. The plugin's collections vanish from config, but **adapter sync does not drop tables**, so data is **retained but orphaned**. `dyrected doctor` reports "orphaned plugin data: `paystack_payments` (1,204 rows)". Re-adding restores access. Deleting the data is an explicit, confirmed action, never a side effect. |
| **Upgrade** | Semver. `pluginApi` bump or `requires.core` mismatch fails loudly. Plugin authors document schema changes. Field additions are non-breaking, removals are major. |
| **Options change** | Re-run the transform (cached by input hash in Cloud). |

Schema migrations for plugin collections follow the framework's existing schema-evolution rules (`database-migrations-and-schema-evolution-spec.md`). A plugin does not ship its own migration engine in v1.

## 9. DX

- `npx dyrected plugin add @dyrected/plugin-paystack` (implemented): installs the package, inserts the plugin call into `dyrected.config.ts` with a typed options stub, and re-runs type generation.
- **Typegen** covers plugin-contributed collections and component keys. `defineAdminComponents` from the registry spec type-checks the app's own overrides against the merged key union.
- **`testPlugin(plugin, options)`** test helper returns the transformed config and runs the contract diagnostics (namespaces, purity check by running twice and comparing, entry-point import rules). Plugin authors use it in their unit tests.
- **`create-dyrected-plugin`** scaffold (later). Generates the two-entry package, a `testPlugin` test and a `cloud: compatible` CI check.
- **Docs:** each plugin page lists its collections, component keys, hooks, permissions and a "Works in Cloud" badge produced by the compat check.

## 10. Cloud Compatibility (design constraint, detailed elsewhere)

To keep "works in Cloud" true for plugins, the contract already requires: a pure `config` transform, two entry points with no Node/DOM crossover, secrets resolved at invocation time, and a declared permission manifest. A plugin that meets the contract and passes the deploy-time compatibility check works on Cloud with no extra work, whether the app installed it through its repo or through the dashboard.

## 11. Implementation Plan and Status

**Phase 1: contract. Done.**
- [x] `definePlugin`, `plugins` on `DyrectedConfig`, the transform pipeline and `ctx` helpers, namespace and dependency diagnostics, `optionsSchema` validation, `resolveSecret`.
- [x] Provenance recording and `testPlugin` (`@dyrected/core/testing`).
- [x] `ctx.serverClient()` so plugin tasks and handlers read and write content through access rules and hooks (M13).

**Phase 2: admin integration. Done, with one manual step.**
- [x] `admin` loader, `adminEntry`, and registry merge with precedence (`mergeAdminComponents`, with a one-time dev notice when an app overrides a plugin key).
- [x] Nuxt generates the plugin components from the config, so Nuxt apps need no admin wiring.
- [x] Next and React apps add one line: `components={mergeAdminComponents(pluginAdmin, appComponents)}`. This is a deliberate choice, not a gap: the admin entry is an ordinary import.
- [x] Typegen over the transformed config, `dyrected plugin add`, permissions manifest types and static lint (`testPlugin` checks fetch hosts against `egress` and `process.env` reads against `secrets`).
- [x] Vue-authored plugin UI (wrapped with `@dyrected/vue/bridge` at package build).

**Phase 3: proof.**
- [x] `@dyrected/plugin-notifications`: collection, scheduled delivery task with retry and backoff, rules that send on create, update and delete (in code through `notify`, or in the admin) with safe templates and JEXL conditions, channels set up in code or in the admin (secrets encrypted with AES-GCM from an `encryptionKey`, write-only in the browser), and one Notifications admin page with Delivery log, Rules and Channels tabs (the plugin's collections are hidden); outbound HTTP (Slack, Telegram, Resend email, WhatsApp Cloud API, signed webhooks).
- [x] Run it in the example apps. `apps/example-saas-nuxt` and `apps/example-creator-next` install it with one config line. Checked against a local SQLite database and a local signed-webhook receiver: the plugin's collection, page, form and retry action reach the schema, a queued message is delivered with a valid HMAC signature, a failing receiver leaves the message `pending` with the error stored and a backed-off retry time, and a bad recipient is rejected. Not checked: the admin screens in a real browser.
- Two things an app must do for any task-based plugin: start the scheduler (Nuxt: `dyrected: { runTasks: true }`; Next: a route that calls `dyrectedNextCronHandler`, called every minute by a platform cron). The examples now do both.
- [ ] Dogfood port of two `thesweetunion` components (`CheckInScanner`, `SendWhatsAppButton`). Not done: that app is outside this repo. A Vue-authored plugin test in `@dyrected/vue` covers the registry merge in the meantime.
- [ ] Paystack and Stripe plugins (wait on M15 endpoints for webhooks).

**Phase 4.**
- [x] Orphaned-data `doctor` check (install records in the hidden `__plugin_installs` collection).
- [ ] `create-dyrected-plugin` scaffold.
- [~] Docs pages in `apps/docs/content/docs/deployment-and-operations/plugins-and-extensions/`: `notifications`, `build-your-own` and the section overview are drafted and pass the docs contract check, but are awaiting human verification (see the review packet in PR #43). Generated per-plugin pages and the "Works in Cloud" badge are not built.
- [ ] Cloud installation (separate spec in `dyrected-pro`).

**Known limits.** Plugin `endpoints` wait on M15. Admin render tests for the notifications page use jsdom with a mocked client; the page has not been exercised in a real browser. Secrets saved from the admin are encrypted at rest only. Cloud's `SecretRef` store (see the Cloud plugin installation spec) replaces that path when it ships. `testPlugin`'s egress lint reads the whole built file, so it can warn about a provider host for a channel the app did not enable.

## 12. Testing

- Pure transform: run twice, identical output. Input config not mutated.
- Namespace violations, duplicate slugs, missing `dependsOn`, `core` range mismatch all produce named diagnostics.
- Registry merge precedence: plugin keys present, app override wins, notice emitted.
- Typegen includes plugin keys. `defineAdminComponents` rejects a wrong key.
- `resolveSecret` returns strings unchanged. A `SecretRef` resolves through a fake secrets provider.
- Entry-point rule: config entry importing React fails the check. Admin entry importing `node:fs` fails.
- Removal leaves data in place. Doctor reports it. Re-adding restores.
- Conformance suite (Cloud parity spec §6.2): each first-party plugin has cases proving identical behavior in-process and in the isolate runtime.

## 13. Decisions

1. **Clashes between app and plugin config:** the app developer chooses per plugin with `precedence`, defaulting to the app (§4.4).
2. **Server endpoints:** plugins register them through `endpoints`, which lands with [HTTP endpoints and webhooks](../../../dyrected-pro/specs/http-endpoints-and-webhooks-spec.md) (M15).
3. **Theming:** plugins add components only, no CSS or tokens.
4. **Setup that needs I/O:** an explicit `setup` action (a normal `defineAction`), never part of `config`.
5. **Vue-authored plugin UI: supported.** The first dogfood plugin ports `thesweetunion` components, which are Vue.
6. **First plugin:** `@dyrected/plugin-notifications`.
