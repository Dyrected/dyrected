import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { applyPlugins } from "@dyrected/core";
import * as leanCore from "@dyrected/core/plugins";
import { testPlugin, testPluginAdmin } from "@dyrected/core/testing";
import { formBuilderPlugin, FORM_BLOCK, FORMS, SUBMISSIONS, SUBMIT_ENDPOINT, turnstile } from "../src/server/index.js";

describe("formBuilderPlugin", () => {
  it("follows the plugin contract and adds its collections, block, endpoint and page", () => {
    const { config, diagnostics } = testPlugin(() => formBuilderPlugin());
    expect(config.collections.map((collection) => collection.slug)).toEqual(expect.arrayContaining([FORMS, SUBMISSIONS]));
    expect(config.blocks?.map((block) => block.slug)).toContain(FORM_BLOCK);
    expect(config.endpoints?.map((endpoint) => endpoint.name)).toContain(SUBMIT_ENDPOINT);
    expect(diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
  });

  it("only offers a captcha switch when a provider is set", () => {
    const names = (plugin: () => ReturnType<typeof formBuilderPlugin>) =>
      testPlugin(plugin).config.collections.find((collection) => collection.slug === FORMS)!.fields.map((field) => field.name);
    expect(names(() => formBuilderPlugin())).not.toContain("captcha");
    expect(names(() => formBuilderPlugin({ captcha: turnstile({ siteKey: "key", secret: "secret" }) }))).toContain("captcha");
  });

  it("declares the captcha provider's host so a platform can allow it", () => {
    const { diagnostics } = testPlugin(() => formBuilderPlugin({ captcha: turnstile({ siteKey: "key", secret: "secret" }) }));
    expect(diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
  });

  it("registers every screen its config uses", async () => {
    await testPluginAdmin(() => formBuilderPlugin(), { admin: () => import("../src/admin/index.js") });
  });

  it("attaches form-builder_form automatically to page builders unless disabled or scoped", () => {
    const hero = { slug: "hero", fields: [{ name: "title", type: "text" as const }] };
    const pages = {
      slug: "pages",
      fields: [
        { name: "layout", type: "blocks" as const, blocks: [hero] },
        { name: "sidebar", type: "blocks" as const, blocks: [hero] },
      ],
    };
    const landing = {
      slug: "landing",
      fields: [{ name: "sections", type: "blocks" as const, blockReferences: ["hero"] }],
    };

    const attached = applyPlugins({ blocks: [hero], collections: [pages, landing], globals: [], plugins: [formBuilderPlugin()] });
    const pagesLayout = attached.collections.find((c) => c.slug === "pages")!.fields.find((f: any) => f.name === "layout") as any;
    const pagesSidebar = attached.collections.find((c) => c.slug === "pages")!.fields.find((f: any) => f.name === "sidebar") as any;
    const landingSections = attached.collections.find((c) => c.slug === "landing")!.fields[0] as any;
    expect(pagesLayout.blocks.map((b: any) => b.slug)).toEqual(["hero", FORM_BLOCK]);
    expect(pagesSidebar.blocks.map((b: any) => b.slug)).toEqual(["hero", FORM_BLOCK]);
    expect(landingSections.blockReferences).toEqual(["hero", FORM_BLOCK]);

    const scoped = applyPlugins({
      blocks: [hero],
      collections: [pages, landing],
      globals: [],
      plugins: [formBuilderPlugin({ blocks: [{ collection: "pages", field: "layout" }] })],
    });
    expect((scoped.collections.find((c) => c.slug === "pages")!.fields[0] as any).blocks.map((b: any) => b.slug)).toEqual(["hero", FORM_BLOCK]);
    expect((scoped.collections.find((c) => c.slug === "pages")!.fields[1] as any).blocks.map((b: any) => b.slug)).toEqual(["hero"]);
    expect((scoped.collections.find((c) => c.slug === "landing")!.fields[0] as any).blockReferences).toEqual(["hero"]);

    const disabled = applyPlugins({ blocks: [hero], collections: [pages], globals: [], plugins: [formBuilderPlugin({ blocks: false })] });
    expect((disabled.collections.find((c) => c.slug === "pages")!.fields[0] as any).blocks.map((b: any) => b.slug)).toEqual(["hero"]);
  });

  it("gates the Forms admin page with options.access and allows repositioning it via overrides", () => {
    const adminRule = "user.roles != null && ('admin' in user.roles)";
    const { config } = testPlugin(() =>
      formBuilderPlugin({
        access: adminRule,
        overrides: {
          "form-builder-center": (nav: any) => ({ ...nav, group: "Marketing", after: "pages" }),
        },
      }),
    );
    const nav = config.admin?.navigation?.find((item: any) => item.slug === "form-builder-center") as any;
    expect(nav.access).toBe(adminRule);
    expect(nav.group).toBe("Marketing");
    expect(nav.after).toBe("pages");
  });

  it("only imports runtime values from @dyrected/core that @dyrected/core/plugins exports for Cloud", () => {
    const serverDir = resolve(__dirname, "../src/server");
    const files = readdirSync(serverDir).filter((name) => name.endsWith(".ts") || name.endsWith(".tsx"));
    const coreExports = leanCore as Record<string, unknown>;
    const missing: string[] = [];

    for (const file of files) {
      const source = readFileSync(resolve(serverDir, file), "utf8");
      for (const match of source.matchAll(/^import\s+\{([^}]+)\}\s+from\s+["']@dyrected\/core["'];/gm)) {
        const clause = match[1]!;
        for (const raw of clause.split(",")) {
          const name = raw.trim();
          if (!name || name.startsWith("type ")) continue;
          const imported = name.split(/\s+as\s+/)[0]!.trim();
          if (!(imported in coreExports)) missing.push(`${file}: ${imported}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });
});
