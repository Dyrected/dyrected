import os from "node:os";
import path from "node:path";
import fs from "fs-extra";
import { afterAll, describe, expect, it } from "vitest";
import { checkPluginLayout } from "@dyrected/core/testing";
import { createPlugin } from "../../utils/plugin-create.js";
import { pluginFiles, pluginNames } from "../../utils/plugin-template.js";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "dyrected-plugin-create-"));
afterAll(() => fs.removeSync(directory));

describe("dyrected plugin create", () => {
  it("names the package, the factory and the collection from one plugin name", () => {
    expect(pluginNames({ name: "audit-log", scope: "@acme" })).toEqual({
      packageName: "@acme/dyrected-plugin-audit-log",
      exportName: "auditLogPlugin",
      collection: "audit-log_entries",
      singular: "Audit Log",
    });
    expect(pluginNames({ name: "reviews" }).packageName).toBe("dyrected-plugin-reviews");
  });

  it("refuses a name or scope Dyrected would refuse later", () => {
    for (const name of ["Reviews", "audit_log", "-x", "x-", "1abc", "a--b", ""]) expect(() => pluginNames({ name }), name).toThrow(/not a valid plugin name/);
    expect(() => pluginNames({ name: "ok", scope: "acme" })).toThrow(/not a valid npm scope/);
  });

  it("writes the three folders, a contract test and a layout test for a React plugin", async () => {
    const result = await createPlugin({ cwd: directory, name: "reviews", admin: "react" });
    expect(result.files).toEqual([
      ".gitignore",
      "README.md",
      "package.json",
      "src/admin/index.tsx",
      "src/server/index.ts",
      "src/shared/types.ts",
      "test/layout.test.ts",
      "test/plugin.test.ts",
      "tsconfig.json",
      "vitest.config.ts",
    ]);
    const pkg = await fs.readJson(path.join(result.dir, "package.json"));
    expect(pkg).toMatchObject({
      name: "dyrected-plugin-reviews",
      type: "module",
      keywords: ["dyrected-plugin"],
      dyrected: { plugin: true, pluginApi: 1, export: "reviewsPlugin" },
      exports: { ".": { import: "./dist/index.js" }, "./admin": { import: "./dist/admin.js" } },
    });
    expect(pkg.scripts.build).toContain("--entry.index src/server/index.ts --entry.admin src/admin/index.tsx");
    expect(pkg.peerDependencies).toMatchObject({ "@dyrected/core": expect.stringMatching(/^\^\d/), "@dyrected/react": expect.any(String) });
    expect(await fs.readFile(path.join(result.dir, "src/server/index.ts"), "utf8")).toContain('adminEntry: "dyrected-plugin-reviews/admin"');
    expect(await fs.readFile(path.join(result.dir, "tsconfig.json"), "utf8")).toContain('"moduleResolution": "bundler"');
  });

  it("writes a plugin that follows its own layout rules, whichever way its screens are written", async () => {
    for (const admin of ["react", "vue", "none"] as const) {
      const result = await createPlugin({ cwd: directory, name: `layout-${admin}`, admin });
      expect(checkPluginLayout(path.join(result.dir, "src")), admin).toEqual([]);
    }
  });

  it("builds a Vue plugin's screens with Vite and bundles the bridge, so apps need no Vue setup", async () => {
    const result = await createPlugin({ cwd: directory, name: "inbox", admin: "vue", scope: "@acme" });
    expect(result.files).toEqual(expect.arrayContaining(["src/admin/index.ts", "src/admin/Dashboard.vue", "src/admin/vue-shim.d.ts", "vite.config.ts"]));
    expect(result.files).not.toContain("src/admin/index.tsx");
    const pkg = await fs.readJson(path.join(result.dir, "package.json"));
    expect(pkg.name).toBe("@acme/dyrected-plugin-inbox");
    expect(pkg.scripts.build).toMatch(/tsup .*&& vite build && tsup --entry\.admin src\/admin\/index\.ts --format esm --dts-only/);
    // The app's copy of the admin is the one the plugin must share, so it is a peer. Vue is bundled, so it is not.
    expect(pkg.peerDependencies).toMatchObject({ "@dyrected/admin": expect.any(String) });
    expect(pkg.peerDependencies.vue).toBeUndefined();
    expect(pkg.devDependencies).toMatchObject({ vue: expect.any(String), "@dyrected/vue": expect.any(String), "@vitejs/plugin-vue": expect.any(String) });
    expect(await fs.readFile(path.join(result.dir, "src/admin/index.ts"), "utf8")).toContain('from "@dyrected/vue/bridge"');
    expect(await fs.readFile(path.join(result.dir, "vitest.config.ts"), "utf8")).toContain("plugin-vue");
  });

  it("writes a plugin with no screens: no admin export, no React", async () => {
    const result = await createPlugin({ cwd: directory, name: "hooks-only", admin: "none" });
    expect(result.files.some((file) => file.startsWith("src/admin"))).toBe(false);
    const pkg = await fs.readJson(path.join(result.dir, "package.json"));
    expect(pkg.exports["./admin"]).toBeUndefined();
    expect(pkg.peerDependencies).toEqual({ "@dyrected/core": expect.any(String) });
    expect(await fs.readFile(path.join(result.dir, "src/server/index.ts"), "utf8")).not.toContain("adminEntry");
    expect(await fs.readFile(path.join(result.dir, "test/plugin.test.ts"), "utf8")).not.toContain("testPluginAdmin");
  });

  it("puts the plugin where --dir says, and will not write over an existing folder", async () => {
    const made = await createPlugin({ cwd: directory, name: "elsewhere", admin: "none", dir: "packages/plugin-elsewhere" });
    expect(made.relativeDir).toBe("packages/plugin-elsewhere");
    expect(await fs.pathExists(path.join(directory, "packages/plugin-elsewhere/package.json"))).toBe(true);
    await expect(createPlugin({ cwd: directory, name: "elsewhere", admin: "none", dir: "packages/plugin-elsewhere" })).rejects.toThrow(/already has files/);
  });

  it("refuses an admin kind it does not know", async () => {
    await expect(createPlugin({ cwd: directory, name: "oops", admin: "svelte" as never })).rejects.toThrow(/react, vue or none/);
  });

  it("writes the same files every time", () => {
    expect(pluginFiles({ name: "reviews", admin: "react", version: "2.28.0" })).toEqual(pluginFiles({ name: "reviews", admin: "react", version: "2.28.0" }));
  });
});
