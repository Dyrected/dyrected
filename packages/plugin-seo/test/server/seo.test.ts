import { afterEach, describe, expect, it, vi } from "vitest";
import { defineConfig } from "@dyrected/core";
import { createDyrectedApp, createServerClient } from "@dyrected/core/server";
import { createClient } from "@dyrected/sdk";
import { testPlugin } from "@dyrected/core/testing";
import { InMemoryAdapter } from "@dyrected/core/conformance";
import { resetHints } from "../../src/shared/env.js";
import { loadSeoSettings, seoPlugin, sitemapEntries } from "../../src/server/index.js";

const base = {
  collections: [
    { slug: "media", fields: [{ name: "alt", type: "text" as const }] },
    { slug: "pages", fields: [{ name: "title", type: "text" as const }, { name: "slug", type: "text" as const }], access: { read: () => true } },
    { slug: "posts", fields: [{ name: "title", type: "text" as const }, { name: "slug", type: "text" as const }], access: { read: ({ user }: any) => user != null || false } },
  ],
};
const options = { siteUrl: "https://example.com", collections: { pages: {}, posts: { path: "/blog/{slug}" } } };

describe("seoPlugin", () => {
  it("passes testPlugin and adds one seo group per collection", () => {
    const { config, diagnostics } = testPlugin(() => seoPlugin({ siteUrl: "https://example.com", collections: ["pages", "posts"] }), { config: base as any });
    expect(diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    for (const slug of ["pages", "posts"]) {
      const group = config.collections.find((c) => c.slug === slug)!.fields.find((f: any) => f.name === "seo") as any;
      expect(group.fields.map((f: any) => f.name)).toEqual(["preview", "metaTitle", "metaDescription", "image", "canonicalUrl", "noindex"]);
      expect(group.fields[3]).toMatchObject({ type: "image", relationTo: "media" });
      expect(group.fields[0].admin).toMatchObject({ component: "seo.preview", seo: { siteUrl: "https://example.com" } });
    }
    expect(config.collections.find((c) => c.slug === "media")!.fields.some((f: any) => f.name === "seo")).toBe(false);
  });

  it("uses a different media collection when asked", () => {
    const { config } = testPlugin(() => seoPlugin({ siteUrl: "https://example.com", collections: ["pages"], mediaCollection: "files" }), { config: { collections: [...base.collections, { slug: "files", fields: [] }] } as any });
    const group = config.collections.find((c) => c.slug === "pages")!.fields.find((f: any) => f.name === "seo") as any;
    expect(group.fields[3].relationTo).toBe("files");
  });

  it("says what is wrong instead of failing silently", () => {
    const run = (o: any) => () => testPlugin(() => seoPlugin(o), { config: base as any });
    expect(run({ siteUrl: "example.com", collections: ["pages"] })).toThrow(/full address/);
    expect(run({ siteUrl: "https://e.com", collections: [] })).toThrow(/at least one collection/);
    expect(run({ siteUrl: "https://e.com", collections: ["nope"] })).toThrow(/do not exist: nope/);
  });

  it("refuses a collection that already has a field named seo, instead of letting it win silently", () => {
    const withSeo = { collections: [...base.collections.slice(0, 1), { slug: "pages", fields: [{ name: "seo", type: "object" as const, fields: [] }] }] };
    expect(() => testPlugin(() => seoPlugin({ siteUrl: "https://e.com", collections: ["pages"] }), { config: withSeo as any })).toThrow(/already has one/);
  });

  it("adds the settings global, public to read and limited to signed-in users to change", () => {
    const { config } = testPlugin(() => seoPlugin({ siteUrl: "https://e.com", collections: ["pages"] }), { config: base as any });
    const global = config.globals?.find((g) => g.slug === "seo_settings") as any;
    expect(global.fields.map((f: any) => f.name)).toEqual(["siteName", "titleTemplate", "defaultDescription", "defaultImage", "twitterHandle", "blockSearchEngines", "disallow", "blockAiCrawlers", "organization"]);
    expect(global.access).toEqual({ read: "true", update: "user != null" });
    expect(global.fields.find((f: any) => f.name === "defaultImage")).toMatchObject({ type: "image", relationTo: "media" });
  });

  it("lets you choose who changes the settings, or keep them all in code", () => {
    const access = testPlugin(() => seoPlugin({ siteUrl: "https://e.com", collections: ["pages"], settingsAccess: "user.roles != null" }), { config: base as any }).config;
    expect((access.globals?.find((g) => g.slug === "seo_settings") as any).access.update).toBe("user.roles != null");
    const none = testPlugin(() => seoPlugin({ siteUrl: "https://e.com", collections: ["pages"], settings: false }), { config: base as any }).config;
    expect(none.globals?.some((g) => g.slug === "seo_settings") ?? false).toBe(false);
  });

  it("can be created with no options, so tools can read its settings", () => {
    expect(seoPlugin(undefined as any).optionsSchema?.map((f) => f.name)).toEqual(["siteUrl", "siteName", "titleTemplate", "mediaCollection", "settings", "settingsAccess"]);
  });
});

describe("sitemapEntries", () => {
  async function setup() {
    const config = defineConfig({ ...(base as any), db: new InMemoryAdapter(), plugins: [seoPlugin(options)] } as any);
    const server = createServerClient(config as any, { allowOverrideAccess: true });
    const seed = { overrideAccess: true };
    await (server as any).collection("pages").create({ title: "Home", slug: "home" }, seed);
    await (server as any).collection("pages").create({ title: "Hidden", slug: "hidden", seo: { noindex: true } }, seed);
    await (server as any).collection("pages").create({ title: "Moved", slug: "moved", seo: { canonicalUrl: "/new-home" } }, seed);
    await (server as any).collection("posts").create({ title: "Private post", slug: "private" }, seed);
    const app = await createDyrectedApp(config as any);
    const http = createClient({ baseUrl: "http://cms.test", fetch: ((input: any, init: any) => app.fetch(new Request(input, init))) as typeof fetch });
    return { server: createServerClient(config as any), http };
  }

  it("lists public pages, skips noindex, honours canonical paths, and leaves out what visitors cannot read", async () => {
    const entries = await sitemapEntries((await setup()).server, options);
    expect(entries.map((e) => e.url).sort()).toEqual(["https://example.com/home", "https://example.com/new-home"]);
    expect(entries[0]!.lastModified).toBeTruthy();
  });

  it("gives the same list through the SDK, which is how a site on Dyrected Cloud reads", async () => {
    const { server, http } = await setup();
    const viaServer = (await sitemapEntries(server, options)).map((e) => e.url).sort();
    const viaHttp = (await sitemapEntries(http as any, options)).map((e) => e.url).sort();
    expect(viaHttp).toEqual(["https://example.com/home", "https://example.com/new-home"]);
    expect(viaHttp).toEqual(viaServer);
  });

  it("says why a collection is missing instead of staying silent", async () => {
    resetHints();
    vi.stubEnv("NODE_ENV", "development");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await sitemapEntries((await setup()).server, options);
    expect(warn.mock.calls.flat().join(" ")).toContain('"posts" is not in the sitemap');
    warn.mockRestore();
    vi.unstubAllEnvs();
  });

  it("loads the saved settings through the Server API and the SDK, and falls back to nothing", async () => {
    const config = defineConfig({ ...(base as any), db: new InMemoryAdapter(), plugins: [seoPlugin(options)] } as any);
    const admin: any = createServerClient(config as any, { allowOverrideAccess: true });
    await admin.global("seo_settings").update({ siteName: "Saved name", twitterHandle: "@saved" }, { overrideAccess: true });
    const app = await createDyrectedApp(config as any);
    const http = createClient({ baseUrl: "http://cms.test", fetch: ((input: any, init: any) => app.fetch(new Request(input, init))) as typeof fetch });
    expect(await loadSeoSettings(createServerClient(config as any))).toMatchObject({ siteName: "Saved name" });
    expect(await loadSeoSettings(http)).toMatchObject({ siteName: "Saved name", twitterHandle: "@saved" });
    expect(await loadSeoSettings({ global: () => ({ get: async () => { throw new Error("denied"); } }) })).toEqual({});
  });
});
