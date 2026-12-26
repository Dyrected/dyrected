import { applyPlugins, type DyrectedConfig } from "@dyrected/core";
import { expect, it } from "vitest";
import { formBuilderPlugin } from "../../src/server/index.js";

it("does not report options that can only be set in code as unknown", () => {
  const config = applyPlugins<DyrectedConfig>({
    collections: [],
    globals: [],
    plugins: [formBuilderPlugin({ forms: [], blocks: false, rateLimit: false, uploads: "media", onSubmit: () => undefined })],
  });
  expect((config.pluginState?.diagnostics ?? []).filter((issue) => issue.message.includes("Unknown option"))).toEqual([]);
});
