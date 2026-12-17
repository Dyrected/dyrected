import { describe, expect, it } from "vitest";
import { pluginAdminEntries, renderPluginRegistry } from "../plugin-registry";

describe("plugin admin registry", () => {
  it("lists admin entries of applied plugins in order, once each", () => {
    const config = {
      pluginState: { plugins: [{ adminEntry: "@a/admin" }, { name: "no-ui" }, { adminEntry: "@b/admin" }, { adminEntry: "@a/admin" }] },
    };
    expect(pluginAdminEntries(config)).toEqual(["@a/admin", "@b/admin"]);
    expect(pluginAdminEntries({})).toEqual([]);
    expect(pluginAdminEntries(undefined)).toEqual([]);
  });

  it("renders an importable module, empty when there are no plugins", () => {
    expect(renderPluginRegistry([])).toBe("\n\nexport default [\n\n];\n");
    const source = renderPluginRegistry(["@a/admin", "@b/admin"]);
    expect(source).toContain('import * as P0 from "@a/admin";');
    expect(source).toContain("P1.default ?? P1,");
  });
});
