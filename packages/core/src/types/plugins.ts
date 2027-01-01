import type { ServerClient } from "../server-client.js";
import type { ConfigDiagnostic } from "../utils/declarative-hooks.js";
import type { DyrectedConfig } from "./app-config.js";
import type { DefinePageInput } from "./pages.js";
import type { DefineWorkspaceOptions } from "./navigation.js";
import type { CollectionConfig, GlobalConfig } from "./schema-config.js";
import type { Block, Field } from "./schema-core.js";
import type { TaskConfig } from "./tasks.js";
import type { EndpointConfig } from "./endpoints.js";
import type { ActionConfig, ViewConfig } from "./views.js";

/**
 * Who wins when the app and a plugin set the same value.
 *
 * - `"app"` (default): the app's value stays and the plugin only fills what the app left unset.
 * - `"plugin"`: the plugin's value replaces the app's.
 *
 * Neither setting lets a plugin replace an access rule.
 */
export type PluginPrecedence = "app" | "plugin";

/** Options every plugin accepts, on top of its own. Plugin authors write no code for these. */
export interface PluginBaseOptions {
  /**
   * Who wins when the app and this plugin set the same value.
   * @default "app"
   */
  precedence?: PluginPrecedence;
  /**
   * Change a collection, global, block, or navigation page this plugin adds, keyed by the slug the plugin gives it.
   * A key that matches nothing the plugin adds is a config error, so typos do not pass silently.
   *
   * @example
   * overrides: {
   *   paystack_payments: (collection) => ({ ...collection, labels: { singular: "Payment", plural: "Payments" } }),
   * }
   */
  overrides?: Record<string, (definition: any) => any>;
}

/** A secret named but not yet read. It comes from the {@link SecretsProvider}, or without one from the environment. */
export interface SecretRef {
  /** The secret's name, for example `"PAYSTACK_SECRET_KEY"`. */
  $secret: string;
}

/** Looks up secrets by name, in place of the environment. When set, it is the only place `secretRef()` looks. */
export interface SecretsProvider {
  resolve(name: string): string | undefined | Promise<string | undefined>;
}

/**
 * A field describing one plugin option. It is an ordinary {@link Field}, so the same definition
 * can validate the option at load and draw an install form.
 */
/**
 * Optional UI rendering hint for a plugin option field so host dashboards
 * (such as Dyrected Cloud) render specialized pickers instead of guessing by field name.
 */
export type PluginOptionUIHint =
  /** Role/access expression picker with common presets plus a custom expression input. */
  | "access"
  /** Collection slug picker populated from the project schema. Combine with `uploadOnly` for media collections. */
  | "collection"
  /** Dropdown listing configured project secret names (for options referencing a secret by name). */
  | "secret-name"
  /** Secret input with reveal/copy controls and a one-click random key generator. */
  | "secret-generate";

/**
 * JSON-serializable filter for `ui: "collection"` plugin option pickers.
 * Keeps `optionsSchema` portable across Cloud V8 isolates (no functions).
 */
export interface PluginCollectionFilter {
  /** Restrict to upload/media collections (`upload: true`). */
  upload?: boolean;
  /** Restrict to authentication collections (`auth: true`). */
  auth?: boolean;
  /** Restrict to collections with versions enabled (`versions: true`). */
  versions?: boolean;
  /** Restrict to collections with drafts enabled (`drafts: true`). */
  drafts?: boolean;
}

export type PluginOptionField = Field extends infer Member
  ? Member extends Field
    ? Omit<Member, "fields"> & {
        /** The value is a secret: UIs mask it and it may be given as a {@link SecretRef}. */
        secret?: boolean;
        /** Optional rendering hint for dashboards and setup wizards. */
        ui?: PluginOptionUIHint;
        /** When `ui` is `"collection"`, restrict which collections appear in the picker. */
        collectionFilter?: PluginCollectionFilter;
        /** Helper text shown beneath the option in dashboards and setup wizards. */
        description?: string;
        /** Placeholder text shown inside text, number, URL, or secret inputs. */
        placeholder?: string;
        /** Fields of an `object` option. They can be secrets too. */
        fields?: PluginOptionField[];
        /** An `object` option may also be given as a list of such objects, for example several webhooks. */
        many?: boolean;
      }
    : never
  : never;

/**
 * What a plugin's code reaches outside the app. Informational when you host Dyrected yourself:
 * the plugin is trusted like any other dependency. A hosting platform can enforce it.
 */
export interface PluginPermissions {
  /** Hosts the plugin's functions may fetch, for example `["api.paystack.co"]`. */
  egress?: string[];
  /** Collections the plugin's functions read and write. */
  collections?: { read?: string[]; write?: string[] };
  /** Secret names the plugin reads. */
  secrets?: string[];
  /** Public routes the plugin exposes. */
  endpoints?: string[];
  /** Hosts the plugin's admin UI connects to. */
  adminNetwork?: string[];
}

/** Lifecycle hook names a plugin can append to with `ctx.addHook`. */
export type PluginHookName = keyof NonNullable<CollectionConfig["hooks"]>;

/**
 * Where a plugin block should appear in the editor.
 * - `"*"` attaches to every `type: "blocks"` field across all non-plugin collections and globals.
 * - `"pages"` attaches to every `type: "blocks"` field on the `pages` collection (or global).
 * - `{ collection: "pages", field?: "layout" }` attaches to that collection (or specific field).
 * - `{ global: "homepage", field?: "sections" }` attaches to that global (or specific field).
 */
export type BlockAttachTarget =
  | string
  | { collection: string; field?: string }
  | { global: string; field?: string };

export interface AddBlockOptions {
  /** Automatically attach the block to matching `type: "blocks"` fields so editors can pick it right away. */
  attachTo?: readonly BlockAttachTarget[];
}

/** One step of a plugin's transform: takes the config so far and returns a new one. */
export type PluginOp = (config: DyrectedConfig) => DyrectedConfig;

/**
 * Helpers passed to a plugin's `config` function. Each `add…` and `extend…` call returns a
 * {@link PluginOp}; run them in order with `ctx.compose`.
 */
export interface PluginContext {
  /** The plugin's own name, which is also its namespace. */
  readonly pluginName: string;
  /** Applies the operations in order and returns the final config. */
  compose(config: DyrectedConfig, ...ops: PluginOp[]): DyrectedConfig;
  /** Adds a collection. Its slug must start `<plugin>_` and must not exist yet. */
  addCollection(collection: CollectionConfig<any>): PluginOp;
  /** Adds a global. Its slug must start `<plugin>_` and must not exist yet. */
  addGlobal(global: GlobalConfig<any>): PluginOp;
  /**
   * Adds a reusable block. Its slug must start `<plugin>_` and must not exist yet.
   * Pass `{ attachTo }` to also attach it to `type: "blocks"` fields so editors can pick it right away.
   */
  addBlock(block: Block, options?: AddBlockOptions): PluginOp;
  /**
   * Merges fields, hooks, access rules and settings into a collection that already exists.
   * Where the app has set the same value, `precedence` decides. Access rules the app set are kept.
   */
  extendCollection(slug: string, patch: Partial<CollectionConfig<any>>): PluginOp;
  /** Adds a background task. Its name must start `<plugin>:`. */
  addTask(task: TaskConfig): PluginOp;
  /**
   * Adds an endpoint that outside services can call. Its name must start `<plugin>/`, so it is served at
   * `/api/webhooks/<plugin>/<name>`.
   */
  addEndpoint(endpoint: EndpointConfig): PluginOp;
  /** Adds an action to a collection. Its name must start `<plugin>.`. */
  addAction(collectionSlug: string, action: ActionConfig): PluginOp;
  /** Adds a view to a collection. On a collection the plugin does not own, its slug must start `<plugin>-`. */
  addView(collectionSlug: string, view: ViewConfig): PluginOp;
  /** Adds an admin page to the navigation. Its slug must start `<plugin>-`. */
  addPage(page: DefinePageInput): PluginOp;
  /** Adds a navigation item. A slug, if it has one, must start `<plugin>-`. */
  addNavigation(item: DefineWorkspaceOptions): PluginOp;
  /**
   * Appends a lifecycle hook to a collection. App hooks run first in `before*` chains and last in
   * `after*` chains.
   */
  addHook<TName extends PluginHookName>(
    collectionSlug: string,
    name: TName,
    hook: NonNullable<NonNullable<CollectionConfig["hooks"]>[TName]>[number],
  ): PluginOp;
  /**
   * Reads a secret option. Call it inside a handler, never while building the config, so the
   * value is not baked into the config or a deploy bundle. A string comes back unchanged; a
   * {@link SecretRef} is looked up in `config.secrets`, or without it in the environment.
   */
  resolveSecret(value: string | SecretRef | undefined): Promise<string>;
  /**
   * The client for reading and writing content from the plugin's own handlers and tasks, built
   * from the finished config. Access rules apply unless a call passes `overrideAccess: true`, which
   * this client allows because plugin handlers are trusted server code. Do not pass the client to
   * code that handles requests. Hooks always run. Call it inside a handler, never while building
   * the config.
   *
   * @example
   * handler: async ({ user }) => {
   *   const server = await ctx.serverClient();
   *   await server.collection("audit-trail_entries").create({ by: user?.email }, { overrideAccess: true });
   * }
   */
  serverClient(): Promise<ServerClient>;
}

/** What a plugin is, as returned by the function passed to `definePlugin`. */
export interface PluginDefinition {
  /** Namespace for everything the plugin adds. Kebab-case and unique. */
  name: string;
  /** Version of the plugin contract the plugin was written for. */
  pluginApi: 1;
  /** Version ranges the plugin needs, for example `{ core: "^2.19.0" }`. */
  requires?: { core?: string };
  /** Names of plugins that must appear earlier in the `plugins` array. */
  dependsOn?: string[];
  /** Describes the plugin's own options. Checked when the config loads. */
  optionsSchema?: PluginOptionField[];
  /**
   * Options that can only be written in code, such as functions and lists of objects, so they have no
   * entry in `optionsSchema`. Listing them stops them being reported as unknown.
   */
  codeOptions?: string[];
  /**
   * Pure, synchronous config transform. The same input and options must give the same output,
   * with no I/O, clock or randomness. Use the `ctx` helpers to add things.
   */
  config: (config: DyrectedConfig, ctx: PluginContext) => DyrectedConfig;
  /**
   * Lazy loader for the plugin's admin components, for example `() => import("./admin")`.
   *
   * Prefer `adminEntry` alone. This loader lives in the config entry, which server code imports, so a
   * bundler such as Next's follows it and pulls the whole admin UI into your API route. Plugins that
   * set `adminEntry` and pass their admin module to `testPluginAdmin` never need it.
   */
  admin?: () => Promise<unknown>;
  /**
   * Module path of the plugin's admin components, for example `"@dyrected/plugin-notifications/admin"`.
   * It must be the package's `./admin` export, whose default export is an `AdminComponents` object
   * with keys that start `<plugin>.`.
   *
   * This is all a plugin needs to ship its UI, and it keeps UI code out of the config entry.
   * Nuxt apps import it for you. In Next and React apps, import it yourself and pass it to
   * `<DyrectedAdmin components={mergeAdminComponents(pluginAdmin, myComponents)} />`.
   */
  adminEntry?: string;
  /** What the plugin's code reaches outside the app. */
  permissions?: PluginPermissions;
}

/** A configured plugin, ready to put in `plugins`. Create one by calling what `definePlugin` returns. */
export interface Plugin extends PluginDefinition {
  /** The options the app passed, including `precedence` and `overrides`. */
  readonly pluginOptions: PluginBaseOptions & Record<string, unknown>;
}

/** What one applied plugin contributed. */
export interface AppliedPlugin {
  name: string;
  precedence: PluginPrecedence;
  dependsOn: string[];
  permissions?: PluginPermissions;
  /** Component keys this plugin's config refers to. */
  componentKeys: string[];
  /** Module path of the plugin's admin components, if it has any. */
  adminEntry?: string;
  /** Collections this plugin added. They stay in the database if the plugin is removed. */
  collections: string[];
}

/** Written by Dyrected once plugins have been applied. Do not set it yourself. */
export interface PluginState {
  plugins: AppliedPlugin[];
  /** Which plugin added or replaced each config path, for example `"collections.orders.fields.taxId"`. */
  provenance: Record<string, string>;
  /** Clashes and blocked changes, one per setting. */
  diagnostics: ConfigDiagnostic[];
}
