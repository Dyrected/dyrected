/**
 * What each plugin has added to the database, remembered across restarts. When a plugin is removed
 * its collections leave the config but their data stays, so this is how `dyrected doctor` finds it.
 */
import type { CollectionConfig, DyrectedConfig } from "../types/index.js";

export const PLUGIN_INSTALLS_COLLECTION = "__plugin_installs";

export const PLUGIN_INSTALLS_COLLECTION_CONFIG: CollectionConfig = {
  slug: PLUGIN_INSTALLS_COLLECTION,
  labels: { singular: "Plugin install", plural: "Plugin installs" },
  fields: [
    { name: "name", type: "text", required: true },
    { name: "collections", type: "json" },
  ],
  access: {
    read: ({ user }) => !!user?.roles?.includes("admin"),
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  admin: { hidden: true },
};

export interface OrphanedPluginData {
  plugin: string;
  collection: string;
  rows: number;
}

/** Saves the collections each applied plugin owns, so they can be found after the plugin is removed. */
export async function recordPluginInstalls(config: DyrectedConfig): Promise<void> {
  const db = config.db;
  const plugins = config.pluginState?.plugins ?? [];
  if (!db || plugins.length === 0) return;

  for (const plugin of plugins) {
    const existing = await db.findOne({ collection: PLUGIN_INSTALLS_COLLECTION, id: plugin.name });
    // Collections a plugin once owned stay recorded: that is the data it may have left behind.
    const known = new Set<string>(Array.isArray(existing?.collections) ? (existing!.collections as string[]) : []);
    const collections = [...new Set([...known, ...plugin.collections])].sort();
    if (existing && collections.length === known.size) continue;
    if (existing) {
      await db.update({ collection: PLUGIN_INSTALLS_COLLECTION, id: plugin.name, data: { collections } });
    } else {
      await db.create({ collection: PLUGIN_INSTALLS_COLLECTION, data: { id: plugin.name, name: plugin.name, collections } });
    }
  }
}

/**
 * Collections a plugin once added that the config no longer has, with how many rows each holds.
 * Needs a database that has run the app at least once with the plugin installed.
 */
export async function findOrphanedPluginData(config: DyrectedConfig): Promise<OrphanedPluginData[]> {
  const db = config.db;
  if (!db) return [];

  const records = await db.find({ collection: PLUGIN_INSTALLS_COLLECTION, limit: 1000 }).catch(() => undefined);
  const live = new Set((config.collections ?? []).map((collection) => collection.slug));
  const orphans: OrphanedPluginData[] = [];
  for (const record of records?.docs ?? []) {
    for (const collection of Array.isArray(record.collections) ? (record.collections as string[]) : []) {
      if (live.has(collection)) continue;
      const found = await db.find({ collection, limit: 1 }).catch(() => undefined);
      if (found && found.total > 0) orphans.push({ plugin: String(record.name), collection, rows: found.total });
    }
  }
  return orphans;
}
