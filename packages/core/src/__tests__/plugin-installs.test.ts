import { describe, expect, it } from "vitest";
import { InMemoryAdapter } from "../conformance/memory-adapter.js";
import { createDyrectedApp } from "../app.js";
import { applyPlugins, definePlugin, findOrphanedPluginData } from "../index.js";

const notes = definePlugin(() => ({
  name: "notes",
  pluginApi: 1,
  config: (cfg, ctx) => ctx.compose(cfg, ctx.addCollection({ slug: "notes_items", fields: [{ name: "text", type: "text" }] })),
}));

const withPlugin = (db: InMemoryAdapter) =>
  ({ db, collections: [{ slug: "pages", fields: [] }], globals: [], plugins: [notes()] }) as any;
const withoutPlugin = (db: InMemoryAdapter) => ({ db, collections: [{ slug: "pages", fields: [] }], globals: [] }) as any;

describe("data left by a removed plugin", () => {
  it("is reported by name, collection and row count, and not while the plugin is installed", async () => {
    const db = new InMemoryAdapter();
    await createDyrectedApp(withPlugin(db));
    await db.create({ collection: "notes_items", data: { text: "a" } });
    await db.create({ collection: "notes_items", data: { text: "b" } });

    expect(await findOrphanedPluginData(applyPlugins(withPlugin(db)))).toEqual([]);

    // The plugin is removed: its collection leaves the config, but nothing drops the data.
    expect(await findOrphanedPluginData(withoutPlugin(db))).toEqual([{ plugin: "notes", collection: "notes_items", rows: 2 }]);

    // Adding it back restores access, so there is nothing left to report.
    await createDyrectedApp(withPlugin(db));
    expect(await findOrphanedPluginData(applyPlugins(withPlugin(db)))).toEqual([]);
  });

  it("reports nothing for a plugin that never stored anything", async () => {
    const db = new InMemoryAdapter();
    await createDyrectedApp(withPlugin(db));
    expect(await findOrphanedPluginData(withoutPlugin(db))).toEqual([]);
  });

  it("does not add the install table to an app without plugins", async () => {
    const config = withoutPlugin(new InMemoryAdapter());
    const { normalizeConfig } = await import("../index.js");
    expect(normalizeConfig(config).collections.some((c) => c.slug === "__plugin_installs")).toBe(false);
  });
});
