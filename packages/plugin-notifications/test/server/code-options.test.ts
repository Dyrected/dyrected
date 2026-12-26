import { applyPlugins, type DyrectedConfig } from "@dyrected/core";
import { expect, it } from "vitest";
import { notificationsPlugin } from "../../src/server/index.js";

it("does not report rules written in code as an unknown option", () => {
  const config = applyPlugins<DyrectedConfig>({
    collections: [],
    globals: [],
    plugins: [notificationsPlugin({ notify: [], email: { from: "A <a@example.com>", apiKey: "k" } })],
  });
  expect((config.pluginState?.diagnostics ?? []).filter((issue) => issue.message.includes("Unknown option"))).toEqual([]);
});
