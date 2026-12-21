/** The `ctx` helpers. They build the change asked for; `applyPlugins` enforces the rules on the result. */
import type { ServerClient } from "../server-client.js";
import type { DyrectedConfig } from "../types/app-config.js";
import type { AddBlockOptions, BlockAttachTarget, PluginContext, PluginOp, SecretsProvider } from "../types/plugins.js";
import type { Block, CollectionConfig, Field, GlobalConfig } from "../types/index.js";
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

function attachBlockToFields(
  fields: Field[],
  block: Block,
  targetField?: string,
): { fields: Field[]; attached: number; matchedName: boolean; matchedType: boolean } {
  let attached = 0;
  let matchedName = false;
  let matchedType = false;
  let changed = false;

  const next = fields.map((field) => {
    const record = field as Field & { fields?: Field[]; blocks?: Block[]; blockReferences?: string[] };
    let current = record;

    if (record.type === "blocks") {
      const isMatch = !targetField || record.name === targetField;
      if (targetField && record.name === targetField) {
        matchedName = true;
        matchedType = true;
      }
      if (isMatch) {
        const hasRefs = Array.isArray(record.blockReferences) && record.blockReferences.length > 0;
        if (hasRefs) {
          if (!record.blockReferences!.includes(block.slug)) {
            current = { ...record, blockReferences: [...record.blockReferences!, block.slug] };
            changed = true;
          }
          attached += 1;
        } else {
          const existing = Array.isArray(record.blocks) ? record.blocks : [];
          if (!existing.some((entry) => entry.slug === block.slug)) {
            current = { ...record, blocks: [...existing, block] };
            changed = true;
          }
          attached += 1;
        }
      }
      return current;
    }

    if (targetField && record.name === targetField) {
      matchedName = true;
    }

    if (Array.isArray(record.fields)) {
      const child = attachBlockToFields(record.fields, block, targetField);
      if (child.matchedName) matchedName = true;
      if (child.matchedType) matchedType = true;
      if (child.attached > 0) {
        attached += child.attached;
        if (child.fields !== record.fields) {
          current = { ...record, fields: child.fields };
          changed = true;
        }
      }
    }

    return current;
  });

  return { fields: changed ? next : fields, attached, matchedName, matchedType };
}

function attachBlock(
  config: DyrectedConfig,
  block: Block,
  targets: readonly BlockAttachTarget[],
  pluginName: string,
  onError: (path: string, message: string) => void,
): DyrectedConfig {
  let collections = config.collections ?? [];
  let globals = config.globals ?? [];

  const updateCollection = (slug: string, targetField: string | undefined, required: boolean) => {
    const index = collections.findIndex((item) => item.slug === slug);
    if (index === -1) {
      if (required) onError(`blocks.${block.slug}`, `Cannot attach block "${block.slug}": collection "${slug}" not found.`);
      return;
    }
    const collection = collections[index]!;
    const result = attachBlockToFields((collection.fields ?? []) as Field[], block, targetField);
    if (required && targetField && !result.matchedName) {
      onError(`blocks.${block.slug}`, `Cannot attach block "${block.slug}": field "${targetField}" not found on collection "${slug}".`);
      return;
    }
    if (required && targetField && !result.matchedType) {
      onError(`blocks.${block.slug}`, `Cannot attach block "${block.slug}": field "${slug}.${targetField}" is not a "blocks" field.`);
      return;
    }
    if (required && result.attached === 0) {
      onError(`blocks.${block.slug}`, `Cannot attach block "${block.slug}": collection "${slug}" has no "blocks" fields.`);
      return;
    }
    if (result.fields !== collection.fields) {
      collections = collections.map((item, idx) =>
        idx === index ? ({ ...item, fields: result.fields } as CollectionConfig<any>) : item,
      );
    }
  };

  const updateGlobal = (slug: string, targetField: string | undefined, required: boolean) => {
    const index = globals.findIndex((item) => item.slug === slug);
    if (index === -1) {
      if (required) onError(`blocks.${block.slug}`, `Cannot attach block "${block.slug}": global "${slug}" not found.`);
      return;
    }
    const global = globals[index]!;
    const result = attachBlockToFields((global.fields ?? []) as Field[], block, targetField);
    if (required && targetField && !result.matchedName) {
      onError(`blocks.${block.slug}`, `Cannot attach block "${block.slug}": field "${targetField}" not found on global "${slug}".`);
      return;
    }
    if (required && targetField && !result.matchedType) {
      onError(`blocks.${block.slug}`, `Cannot attach block "${block.slug}": field "${slug}.${targetField}" is not a "blocks" field.`);
      return;
    }
    if (required && result.attached === 0) {
      onError(`blocks.${block.slug}`, `Cannot attach block "${block.slug}": global "${slug}" has no "blocks" fields.`);
      return;
    }
    if (result.fields !== global.fields) {
      globals = globals.map((item, idx) =>
        idx === index ? ({ ...item, fields: result.fields } as GlobalConfig<any>) : item,
      );
    }
  };

  for (const target of targets) {
    if (target === "*") {
      for (const collection of collections) {
        if (collection.slug.startsWith(`${pluginName}_`) || collection.slug.startsWith("__")) continue;
        updateCollection(collection.slug, undefined, false);
      }
      for (const global of globals) {
        if (global.slug.startsWith(`${pluginName}_`)) continue;
        updateGlobal(global.slug, undefined, false);
      }
    } else if (typeof target === "string") {
      if (collections.some((item) => item.slug === target)) {
        updateCollection(target, undefined, true);
      } else if (globals.some((item) => item.slug === target)) {
        updateGlobal(target, undefined, true);
      } else {
        onError(`blocks.${block.slug}`, `Cannot attach block "${block.slug}": collection or global "${target}" not found.`);
      }
    } else if ("collection" in target) {
      updateCollection(target.collection, target.field, true);
    } else if ("global" in target) {
      updateGlobal(target.global, target.field, true);
    }
  }

  return { ...config, collections, globals };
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
    addBlock: (block: Block, options?: AddBlockOptions) => (config) => {
      const next = add("blocks", block)(config);
      if (!options?.attachTo?.length) return next;
      return attachBlock(next, block, options.attachTo, pluginName, onError);
    },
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
