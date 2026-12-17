import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { definePlugin } from "../index.js";
import { testPlugin } from "../testing.js";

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
