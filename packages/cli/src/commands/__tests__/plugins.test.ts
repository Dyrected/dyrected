import os from "node:os";
import path from "node:path";
import fs from "fs-extra";
import { afterAll, describe, expect, it } from "vitest";
import { applyPlugins, definePlugin } from "@dyrected/core";
import { runGenerateTypes } from "../../utils/type-generator.js";
import { describeOrphanedData, describePlugins } from "../doctor.js";

const reviews = definePlugin(() => ({
  name: "reviews",
  pluginApi: 1,
  permissions: { egress: ["api.example.com"] },
  config: (cfg, ctx) =>
    ctx.compose(
      cfg,
      ctx.addCollection({
        slug: "reviews_entries",
        fields: [{ name: "stars", type: "number", admin: { component: "reviews.stars" } }],
      }),
      ctx.extendCollection("orders", { labels: { singular: "Purchase", plural: "Purchases" } }),
      ctx.addPage({ slug: "reviews-inbox", label: "Reviews", component: "reviews.inbox" }),
    ),
}));

const orders = { slug: "orders", labels: { singular: "Order", plural: "Orders" }, fields: [] };

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "dyrected-plugins-"));
afterAll(() => fs.removeSync(directory));

describe("CLI with plugins", () => {
  it("generates types for plugin collections and component keys, from a plain config object", async () => {
    // Written without `defineConfig`, so only the CLI applies the plugin.
    const config = path.join(directory, "dyrected.config.mjs");
    fs.writeFileSync(
      config,
      `export default {
        collections: [${JSON.stringify(orders)}],
        globals: [],
        plugins: [{
          name: "reviews", pluginApi: 1, pluginOptions: {},
          config: (cfg, ctx) => ctx.compose(cfg,
            ctx.addCollection({ slug: "reviews_entries", fields: [{ name: "stars", type: "number", admin: { component: "reviews.stars" } }] }),
            ctx.addPage({ slug: "reviews-inbox", label: "Reviews", component: "reviews.inbox" })),
        }],
      };`,
    );
    const output = path.join(directory, "dyrected-types.ts");
    await runGenerateTypes({ config, output });
    const types = fs.readFileSync(output, "utf8");
    expect(types).toContain("interface Reviews_entries");
    expect(types).toContain('"reviews.stars"');
    expect(types).toContain('"reviews.inbox"');
  });

  it("has doctor list each plugin, its reach and its clashes", () => {
    const report = describePlugins(applyPlugins({ collections: [orders], globals: [], plugins: [reviews()] })).map((finding) => finding.message).join("\n");
    expect(report).toContain('reviews (precedence "app")');
    expect(report).toContain("api.example.com");
    expect(report).toContain("collections.orders.labels.singular");
  });

  it("has doctor describe data a removed plugin left behind", () => {
    const [finding] = describeOrphanedData([{ plugin: "reviews", collection: "reviews_entries", rows: 1204 }]);
    expect(finding!.message).toContain('"reviews_entries" (1204 rows)');
    expect(finding!.message).toContain('"reviews"');
    expect(describeOrphanedData([])).toEqual([]);
  });
});
