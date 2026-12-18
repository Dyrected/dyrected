import os from "node:os";
import path from "node:path";
import fs from "fs-extra";
import { afterAll, describe, expect, it } from "vitest";
import { addPluginToConfig, adminInstructions, optionsStub, readPluginPackage } from "../plugin-add.js";

const plugin = { packageName: "@acme/plugin-notes", exportName: "notesPlugin", options: "" };

describe("addPluginToConfig", () => {
  it("creates the plugins array and the import", () => {
    const result = addPluginToConfig(
      `import { defineConfig } from "@dyrected/core";\nimport { posts } from "./posts";\n\nexport default defineConfig({\n  collections: [posts],\n  globals: [],\n});\n`,
      plugin,
    );
    expect(result).toMatchObject({ changed: true });
    const { content } = result as { content: string };
    expect(content).toContain('import { notesPlugin } from "@acme/plugin-notes";');
    expect(content).toMatch(/plugins: \[\s*notesPlugin\(\),\s*\],/);
    expect(content.indexOf("import { notesPlugin }")).toBeGreaterThan(content.indexOf('import { posts }'));
  });

  it("appends to an existing array, with or without a trailing comma, and keeps comments intact", () => {
    for (const existing of ["[seoPlugin()]", "[\n    seoPlugin(),\n  ]", "[ /* ] */ seoPlugin() ]"]) {
      const source = `import { defineConfig } from "@dyrected/core";\nexport default defineConfig({ plugins: ${existing}, collections: [] });\n`;
      const { content } = addPluginToConfig(source, plugin) as { content: string };
      expect(content).toMatch(/seoPlugin\(\),\s*notesPlugin\(\),\s*\]/);
    }
  });

  it("does nothing when the plugin is already there", () => {
    const source = `import { notesPlugin } from "x";\nexport default defineConfig({ plugins: [notesPlugin({})], collections: [] });`;
    expect(addPluginToConfig(source, plugin)).toEqual({ content: source, changed: false });
  });

  it("explains when it cannot find where to add", () => {
    expect(addPluginToConfig("export default {};", plugin)).toHaveProperty("error");
  });
});

describe("optionsStub", () => {
  it("lists required options with usable placeholders and mentions the optional ones", () => {
    const stub = optionsStub([
      { name: "from", type: "email", required: true },
      { name: "apiKey", type: "text", required: true, secret: true } as any,
      { name: "mode", type: "select", required: true, options: ["live", "test"] },
      { name: "retries", type: "number" },
    ]);
    expect(stub).toContain('from: "you@example.com",');
    expect(stub).toContain("apiKey: process.env.API_KEY!,");
    expect(stub).toContain('mode: "live",');
    expect(stub).toContain("// retries: number");
    expect(optionsStub(undefined)).toBe("");
  });
});

describe("readPluginPackage and instructions", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "dyrected-add-"));
  afterAll(() => fs.removeSync(directory));

  it("reads the plugin's export, and refuses packages that are not plugins", async () => {
    fs.outputJsonSync(path.join(directory, "node_modules/good/package.json"), { dyrected: { plugin: true, export: "goodPlugin" } });
    fs.outputJsonSync(path.join(directory, "node_modules/plain/package.json"), { name: "plain" });
    fs.outputJsonSync(path.join(directory, "node_modules/noexport/package.json"), { dyrected: { plugin: true } });
    await expect(readPluginPackage(directory, "good")).resolves.toEqual({ name: "good", exportName: "goodPlugin" });
    await expect(readPluginPackage(directory, "plain")).rejects.toThrow(/not a Dyrected plugin/);
    await expect(readPluginPackage(directory, "noexport")).rejects.toThrow(/dyrected\.export/);
    await expect(readPluginPackage(directory, "missing")).rejects.toThrow(/not installed/);
  });

  it("tells Nuxt apps nothing to do and other apps the one line to add", () => {
    expect(adminInstructions("nuxt", "x/admin", "xPlugin")[0]).toMatch(/for you/);
    expect(adminInstructions("next", "x/admin", "xPlugin").join("\n")).toContain('mergeAdminComponents(xAdmin, myComponents)');
    expect(adminInstructions("next", undefined, "xPlugin")).toEqual([]);
  });
});
