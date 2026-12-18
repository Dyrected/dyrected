/** The `ctx` helpers. They build the change asked for; `applyPlugins` enforces the rules on the result. */
import type { ServerClient } from "../server-client.js";
import type { DyrectedConfig } from "../types/app-config.js";
import type { PluginContext, PluginOp, SecretsProvider } from "../types/plugins.js";
import type { CollectionConfig } from "../types/schema-config.js";
import { definePage } from "../types/pages.js";
import { mergeObject } from "./merge.js";
import { resolveSecretValue } from "./secrets.js";
import { getServerClientFactory } from "./server-client-registry.js";

/**
 * One client per finished config, shared by all its plugins, so tables are checked once. Plugin handlers and
 * tasks are trusted server code, so this client may skip access rules (`overrideAccess`). It is never handed to
 * request-handling code.
 */
const clients = new WeakMap<DyrectedConfig, Promise<ServerClient>>();

function serverClient(plugin: string, config: DyrectedConfig | undefined): Promise<ServerClient> {
  if (!config) {
    return Promise.reject(
      new Error(`[dyrected] Plugin "${plugin}" called serverClient() while building the config. Call it inside a handler.`),
    );
  }
  let client = clients.get(config);
  if (!client) {
    const create = getServerClientFactory();
    if (!create) {
      return Promise.reject(
        new Error(
          `[dyrected] Plugin "${plugin}" called serverClient() before the Server API was loaded. ` +
            `Import anything from "@dyrected/core/server" in your server code, or start the app with createDyrectedApp.`,
        ),
      );
    }
    client = Promise.resolve(create(config, { allowOverrideAccess: true }));
    clients.set(config, client);
  }
  return client;
}

export function createPluginContext(
  pluginName: string,
  /** The config once every plugin has run, or `undefined` while they are still running. */
  finished: () => DyrectedConfig | undefined,
  secrets: () => SecretsProvider | undefined,
  onError: (path: string, message: string) => void,
): PluginContext {
  const add = (list: "collections" | "globals" | "blocks", item: { slug: string }): PluginOp => {
    return (config) => {
      const existing = (config[list] ?? []) as Array<{ slug: string }>;
      if (existing.some((other) => other.slug === item.slug)) {
        onError(`${list}.${item.slug}`, `"${item.slug}" already exists. Use extendCollection to change a collection.`);
        return config;
      }
      return { ...config, [list]: [...existing, item] };
    };
  };

  const withCollection = (slug: string, change: (collection: CollectionConfig<any>) => CollectionConfig<any>): PluginOp => {
    return (config) => {
      if (!config.collections?.some((collection) => collection.slug === slug)) {
        onError(`collections.${slug}`, `There is no collection "${slug}" to change.`);
        return config;
      }
      return {
        ...config,
        collections: config.collections.map((collection) => (collection.slug === slug ? change(collection) : collection)),
      };
    };
  };

  const addNavigation: PluginContext["addNavigation"] = (item) => (config) => ({
    ...config,
    admin: { ...config.admin, navigation: [...(config.admin?.navigation ?? []), item] },
  });

  return {
    pluginName,
    compose: (config, ...ops) => ops.reduce((current, op) => op(current), config),
    addCollection: (collection) => add("collections", collection),
    addGlobal: (global) => add("globals", global),
    addBlock: (block) => add("blocks", block),
    extendCollection: (slug, patch) =>
      withCollection(
        slug,
        (collection) =>
          mergeObject(collection as any, patch as any, ["collections", slug], {
            mode: "patch",
            winner: "incoming",
          }) as unknown as CollectionConfig<any>,
      ),
    addTask: (task) => (config) => ({ ...config, tasks: [...(config.tasks ?? []), task] }),
    addEndpoint: (endpoint) => (config) => ({ ...config, endpoints: [...(config.endpoints ?? []), endpoint] }),
    addAction: (slug, action) =>
      withCollection(slug, (collection) => ({ ...collection, actions: [...(collection.actions ?? []), action] })),
    addView: (slug, view) =>
      withCollection(slug, (collection) => ({ ...collection, views: [...(collection.views ?? []), view] })),
    addPage: (page) => addNavigation(definePage(page)),
    addNavigation,
    addHook: (slug, name, hook) =>
      withCollection(slug, (collection) => {
        const hooks = (collection.hooks ?? {}) as Record<string, unknown[]>;
        const existing = hooks[name] ?? [];
        const next = name.startsWith("after") ? [hook, ...existing] : [...existing, hook];
        return { ...collection, hooks: { ...hooks, [name]: next } as CollectionConfig["hooks"] };
      }),
    resolveSecret: (value) => resolveSecretValue(value, secrets(), pluginName),
    serverClient: () => serverClient(pluginName, finished()),
  };
}
