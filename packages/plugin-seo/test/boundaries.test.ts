import { describe, it } from "vitest";
import { testPluginLayout } from "@dyrected/core/testing";

/**
 * `src/` is three folders with one-way rules, so the browser never receives server code and the server never
 * loads React: `shared/` imports only itself, `server/` imports `shared/` and itself, and `admin/` imports
 * `shared/` and itself. A file that breaks a rule fails here, with the line to fix.
 */
describe("the plugin's folders", () => {
  it("follow the layout rules", () => {
    testPluginLayout(new URL("../src", import.meta.url).pathname);
  });
});
