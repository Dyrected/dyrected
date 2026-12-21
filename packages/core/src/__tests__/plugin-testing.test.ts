import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { definePlugin } from "../index.js";
import { checkPluginLayout, testPlugin, testPluginAdmin, testPluginLayout } from "../testing.js";

/** A plugin package's source files, written where the type checker does not read them. */
const directory = mkdtempSync(join(tmpdir(), "dyrected-plugin-"));
const files = {
  "good-config.ts": `import { helper } from "./helper.js";\nimport type { FC } from "react";\nexport const admin = () => import("./admin-ui.js");\n`,
  "helper.ts": `export const helper = 1;\n`,
  "admin-ui.ts": `import React from "react";\nexport default {};\n`,
  "bad-config.ts": `import "./uses-react.js";\n`,
  "uses-react.ts": `import { useState } from "react";\n`,
  "bad-admin.ts": `import fs from "node:fs";\nexport default {};\n`,
};
for (const [name, source] of Object.entries(files)) writeFileSync(join(directory, name), source);
afterAll(() => rmSync(directory, { recursive: true, force: true }));
const fixture = (name: keyof typeof files) => join(directory, name);

const good = definePlugin<{ label?: string }>((options) => ({
  name: "notes",
  pluginApi: 1,
  config: (cfg, ctx) =>
    ctx.compose(
      cfg,
      ctx.addCollection({ slug: "notes_items", labels: { singular: options.label ?? "Note", plural: "Notes" }, fields: [] }),
      ctx.addTask({ name: "notes:clean", run: () => {} }),
    ),
}));

describe("testPlugin", () => {
  it("returns the transformed config and advises on a collection with no access rules", () => {
    const { config, diagnostics } = testPlugin(() => good());
    expect(config.collections[0]!.slug).toBe("notes_items");
    expect(diagnostics.map((d) => d.path)).toEqual(["collections.notes_items.access"]);
  });

  it("fails a transform that is not pure", () => {
    let runs = 0;
    const impure = definePlugin(() => ({
      name: "impure",
      pluginApi: 1,
      config: (cfg) => ({ ...cfg, admin: { meta: { titleSuffix: String(++runs) } } }),
    }));
    expect(() => testPlugin(() => impure())).toThrow(/not pure: `config.admin.meta.titleSuffix`/);
  });

  it("fails a transform that changes its input", () => {
    const mutating = definePlugin(() => ({
      name: "mutating",
      pluginApi: 1,
      config: (cfg) => {
        cfg.collections.push({ slug: "mutating_x", fields: [] });
        return cfg;
      },
    }));
    expect(() => testPlugin(() => mutating())).toThrow(TypeError);
  });

  it("checks the entry files, ignoring type imports and lazy imports", () => {
    expect(() => testPlugin(() => good(), { entries: { config: fixture("good-config.ts") } })).not.toThrow();
    expect(() => testPlugin(() => good(), { entries: { config: fixture("bad-config.ts") } })).toThrow(
      /must not import UI code.*"react"/,
    );
    expect(() => testPlugin(() => good(), { entries: { admin: fixture("bad-admin.ts") } })).toThrow(
      /must not import Node built-ins.*"node:fs"/,
    );
  });
});

describe("testPlugin permissions lint", () => {
  const withPermissions = (permissions: any) =>
    definePlugin(() => ({ name: "notes", pluginApi: 1, permissions, config: (cfg) => cfg }));
  const entry = (source: string) => {
    writeFileSync(join(directory, "lint-entry.ts"), source);
    return join(directory, "lint-entry.ts");
  };

  it("flags a fetch to a host that is not declared, and an env var that is not listed", () => {
    const source = `export const send = () => fetch("https://api.other.com/v1"); export const key = process.env.NOTES_KEY;`;
    const { diagnostics } = testPlugin(() => withPermissions({ egress: ["api.example.com"] })(), { entries: { config: entry(source) } });
    const messages = diagnostics.map((d) => d.message);
    expect(messages.some((m) => m.includes("api.other.com"))).toBe(true);
    expect(messages.some((m) => m.includes("NOTES_KEY"))).toBe(true);
  });

  it("is quiet when the code stays inside what the plugin declares", () => {
    const source = `export const send = () => fetch("https://api.example.com/v1"); export const key = process.env.NOTES_KEY;`;
    const { diagnostics } = testPlugin(
      () => withPermissions({ egress: ["api.example.com"], secrets: ["NOTES_KEY"] })(),
      { entries: { config: entry(source) } },
    );
    expect(diagnostics).toEqual([]);
  });
});

describe("testPluginAdmin", () => {
  const plugin = (keys: string[], registers: string[], entry: string | null = "notes/admin") =>
    definePlugin(() => ({
      name: "notes",
      pluginApi: 1,
      adminEntry: entry ?? undefined,
      config: (cfg, ctx) =>
        ctx.compose(cfg, ...keys.map((key, index) => ctx.addPage({ slug: `notes-page-${index}`, label: "Page", component: key }))),
    }));
  const admin = (registers: string[]) => async () => ({ default: { pages: Object.fromEntries(registers.map((key) => [key, () => null])) } });

  it("passes when every key the config uses is registered under the plugin's name", async () => {
    const result = await testPluginAdmin(() => plugin(["notes.inbox"], [])(), { admin: admin(["notes.inbox", "notes.extra"]) });
    expect(result.unused).toEqual(["notes.extra"]);
  });

  it("fails on a missing key, a wrongly named key, or a missing adminEntry", async () => {
    await expect(testPluginAdmin(() => plugin(["notes.inbox"], [])(), { admin: admin([]) })).rejects.toThrow(/does not register it/);
    await expect(testPluginAdmin(() => plugin(["notes.inbox"], [])())).rejects.toThrow(/pass your admin module/);
    await expect(testPluginAdmin(() => plugin([], [])(), { admin: admin(["inbox"]) })).rejects.toThrow(/must start with "notes\."/);
    await expect(testPluginAdmin(() => plugin(["notes.inbox"], [], null)(), { admin: admin(["notes.inbox"]) })).rejects.toThrow(/no `adminEntry`/);
  });
});

describe("testPluginLayout", () => {
  /** Writes a plugin's `src/` folder and returns its path. */
  function plugin(files: Record<string, string>): string {
    const root = mkdtempSync(join(tmpdir(), "dyrected-layout-"));
    for (const [name, source] of Object.entries(files)) {
      mkdirSync(join(root, name, ".."), { recursive: true });
      writeFileSync(join(root, name), source);
    }
    return root;
  }

  it("accepts a plugin whose folders only import what they may", () => {
    const src = plugin({
      "shared/rules.ts": `import type { DyrectedConfig } from "@dyrected/core";\nexport const rules = 1;\n`,
      "server/index.ts": `import { rules } from "../shared/rules.js";\nimport { readFileSync } from "node:fs";\nexport const x = rules;\n`,
      "admin/index.tsx": `import { useState } from "react";\nimport { rules } from "../shared/rules.js";\nexport default {};\n`,
    });
    expect(checkPluginLayout(src)).toEqual([]);
    expect(() => testPluginLayout(src)).not.toThrow();
  });

  it("names the file and line when the server reaches the admin, or the admin the server", () => {
    const src = plugin({
      "shared/a.ts": `export const a = 1;\n`,
      "server/index.ts": `import { Page } from "../admin/index.js";\n`,
      "admin/index.tsx": `import "react";\nimport { x } from "../server/index.js";\n`,
    });
    expect(checkPluginLayout(src)).toEqual([
      "server/index.ts:1 server/ must not import admin/ (\"../admin/index.js\").",
      "admin/index.tsx:2 admin/ must not import server/ (\"../server/index.js\").",
    ]);
    expect(() => testPluginLayout(src)).toThrow(/break the layout rules/);
  });

  it("keeps React out of server and shared, and Node out of admin and shared", () => {
    const src = plugin({
      "shared/a.ts": `import { createElement } from "react";\nimport fs from "node:fs";\n`,
      "server/index.ts": `import { Button } from "@dyrected/react";\nimport type { AdminComponents } from "@dyrected/react";\n`,
      "admin/index.tsx": `import fs from "node:fs";\nimport { createServerClient } from "@dyrected/core/server";\n`,
    });
    expect(checkPluginLayout(src).map((line) => line.replace(/ \(.*|\.$/, ""))).toEqual([
      "shared/a.ts:1 shared/ must not import \"react\"",
      "shared/a.ts:2 shared/ must not import \"node:fs\"",
      "server/index.ts:1 server/ must not import \"@dyrected/react\"",
      "admin/index.tsx:1 admin/ must not import \"node:fs\"",
      "admin/index.tsx:2 admin/ must not import \"@dyrected/core/server\"",
    ]);
  });

  it("keeps values from the main core entry out of admin and shared, but allows its types and the browser-safe jexl entry", () => {
    const src = plugin({
      "shared/a.ts": `import type { DyrectedConfig } from "@dyrected/core";\nimport { evaluateJexlSync } from "@dyrected/core/jexl";\n`,
      "server/index.ts": `import { definePlugin } from "@dyrected/core";\n`,
      "admin/index.tsx": `import { getJexlSyntaxError } from "@dyrected/core";\nimport { evaluateJexlSync } from "@dyrected/core/jexl";\n`,
    });
    expect(checkPluginLayout(src)).toEqual(['admin/index.tsx:1 admin/ must not import "@dyrected/core".']);
  });

  it("asks for nothing but the plugin folders in src/, and ignores code samples inside template strings", () => {
    const src = plugin({
      "shared/a.ts": "export const sample = `\nimport x from \"../server/nope\";\n`;\n",
      "helpers.ts": `export const x = 1;\n`,
    });
    expect(checkPluginLayout(src)).toEqual(["src/ should hold only shared, server, admin, client. Move helpers.ts into one of them."]);
  });

  it("may use React and shared code, and nothing from the server, the admin, Node or core", () => {
    const ok = plugin({
      "shared/a.ts": `export const a = 1;\n`,
      "client/form.tsx": `import { useState } from "react";\nimport { a } from "../shared/a.js";\nimport type { Field } from "@dyrected/core";\n`,
    });
    expect(checkPluginLayout(ok)).toEqual([]);

    const bad = plugin({
      "shared/a.ts": `export const a = 1;\n`,
      "server/index.ts": `import "../client/form.js";\n`,
      "client/form.tsx": `import fs from "node:fs";\nimport { Card } from "@dyrected/admin";\nimport { definePlugin } from "@dyrected/core";\nimport "../admin/index.js";\n`,
      "admin/index.tsx": `import "../client/form.js";\n`,
    });
    expect(checkPluginLayout(bad)).toEqual([
      'server/index.ts:1 server/ must not import client/ ("../client/form.js").',
      'admin/index.tsx:1 admin/ must not import client/ ("../client/form.js").',
      'client/form.tsx:1 client/ must not import "node:fs".',
      'client/form.tsx:2 client/ must not import "@dyrected/admin".',
      'client/form.tsx:3 client/ must not import "@dyrected/core".',
      'client/form.tsx:4 client/ must not import admin/ ("../admin/index.js").',
    ]);
  });
});
