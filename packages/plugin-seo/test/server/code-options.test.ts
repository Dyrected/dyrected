import { applyPlugins, type DyrectedConfig } from "@dyrected/core";
import { expect, it } from "vitest";
import { seoPlugin } from "../../src/server/index.js";

it("does not report options that can only be set in code as unknown", () => {
  const config = applyPlugins<DyrectedConfig>({
    collections: [{ slug: "pages", fields: [{ name: "title", type: "text" }] }],
    globals: [],
    plugins: [seoPlugin({ siteUrl: "https://example.com", collections: ["pages"], indexable: false })],
  });
  expect((config.pluginState?.diagnostics ?? []).filter((issue) => issue.message.includes("Unknown option"))).toEqual([]);
});
