import { afterEach, describe, expect, it, vi } from "vitest";
import { defineConfig } from "@dyrected/core";
import { createDyrectedApp, createServerClient } from "@dyrected/core/server";
import { createClient } from "@dyrected/sdk";
import { testPlugin } from "@dyrected/core/testing";
import { InMemoryAdapter } from "@dyrected/core/conformance";
import { resetHints } from "../../src/shared/env.js";
import { findTranslations, loadSeoSettings, seoPlugin, sitemapEntries } from "../../src/server/index.js";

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

  it("puts the SEO fields on their own tab, unless renamed or turned off", () => {
    const tabFor = (tab?: string) => {
      const { config } = testPlugin(() => seoPlugin({ siteUrl: "https://example.com", collections: ["pages"], tab }), { config: base as any });
      return (config.collections.find((c) => c.slug === "pages")!.fields.find((f: any) => f.name === "seo") as any).admin?.tab;
    };
    expect(tabFor()).toBe("SEO");
    expect(tabFor("Search")).toBe("Search");
    expect(tabFor("")).toBeUndefined();
  });

  it("tells the empty social image field to show what the page would use instead", () => {
    const placeholderFor = (extra: object) => {
      const { config } = testPlugin(() => seoPlugin({ siteUrl: "https://example.com", collections: ["pages"], ...extra }), { config: base as any });
      return (config.collections.find((c) => c.slug === "pages")!.fields.find((f: any) => f.name === "seo") as any).fields[3].admin.placeholderFrom;
    };
    const fromSettings = { global: "seo_settings", field: "defaultImage" };
    expect(placeholderFor({})).toEqual([fromSettings]);
    expect(placeholderFor({ collections: { pages: { imageField: "cover" } } })).toEqual([{ field: "cover" }, fromSettings]);
    expect(placeholderFor({ settings: false })).toEqual([]);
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
    expect(seoPlugin(undefined as any).optionsSchema?.map((f) => f.name)).toEqual(["siteUrl", "siteName", "titleTemplate", "tab", "mediaCollection", "settings", "settingsAccess"]);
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

describe("alternate languages on the server", () => {
  const i18n = { locales: ["en", "fr"], defaultLocale: "en" };
  const lang = { siteUrl: "https://example.com", i18n, collections: { pages: { path: "/{locale}/{slug}" } } };
  const pagesBase = { collections: [{ slug: "media", fields: [] }, { slug: "pages", fields: [{ name: "title", type: "text" as const }, { name: "slug", type: "text" as const }], access: { read: () => true } }] };

  it("adds a language field and a translation key, or reuses the ones the collection has", () => {
    const added = testPlugin(() => seoPlugin(lang as any), { config: pagesBase as any }).config.collections.find((c) => c.slug === "pages")!;
    const select = added.fields.find((f: any) => f.name === "locale") as any;
    expect(select).toMatchObject({ type: "select", defaultValue: "en", options: [{ label: "en", value: "en" }, { label: "fr", value: "fr" }] });
    expect(added.fields.find((f: any) => f.name === "translationKey")).toMatchObject({ type: "text" });

    const own = { collections: [{ slug: "media", fields: [] }, { slug: "pages", fields: [{ name: "title", type: "text" }, { name: "slug", type: "text" }, { name: "locale", type: "text" }, { name: "group", type: "text" }] }] };
    const reused = testPlugin(() => seoPlugin({ ...lang, i18n: { ...i18n, translationKeyField: "group" } } as any), { config: own as any }).config.collections.find((c) => c.slug === "pages")!;
    expect(reused.fields.filter((f: any) => f.name === "locale")).toHaveLength(1);
    expect(reused.fields.filter((f: any) => f.name === "group")).toHaveLength(1);
    expect(reused.fields.some((f: any) => f.name === "translationKey")).toBe(false);
  });

  it("refuses a default language that is not one of the languages, and an empty list", () => {
    const run = (i: any) => () => testPlugin(() => seoPlugin({ ...lang, i18n: i } as any), { config: pagesBase as any });
    expect(run({ locales: ["en"], defaultLocale: "fr" })).toThrow(/not in `i18n.locales`/);
    expect(run({ locales: [], defaultLocale: "en" })).toThrow(/at least one language/);
  });

  async function seeded() {
    const config = defineConfig({ ...(pagesBase as any), db: new InMemoryAdapter(), plugins: [seoPlugin(lang as any)] } as any);
    const admin: any = createServerClient(config as any, { allowOverrideAccess: true });
    const seed = { overrideAccess: true };
    const make = (data: object) => admin.collection("pages").create(data, seed);
    await make({ title: "About", slug: "about", locale: "en", translationKey: "about" });
    await make({ title: "À propos", slug: "a-propos", locale: "fr", translationKey: "about" });
    await make({ title: "Hidden", slug: "cache", locale: "fr", translationKey: "about", seo: { noindex: true } });
    await make({ title: "Pricing", slug: "pricing", locale: "en", translationKey: "pricing" });
    await make({ title: "Alone", slug: "alone", locale: "en" });
    const app = await createDyrectedApp(config as any);
    const http = createClient({ baseUrl: "http://cms.test", fetch: ((input: any, init: any) => app.fetch(new Request(input, init))) as typeof fetch });
    return { server: createServerClient(config as any), http, admin };
  }

  it("puts hreflang alternates in the sitemap, leaving out hidden pages and pages with no translations", async () => {
    const { server, http } = await seeded();
    for (const source of [server, http as any]) {
      const entries = await sitemapEntries(source, lang as any);
      const about = entries.find((e) => e.url === "https://example.com/en/about")!;
      expect(about.alternates?.languages).toEqual({ en: "https://example.com/en/about", fr: "https://example.com/fr/a-propos", "x-default": "https://example.com/en/about" });
      expect(entries.find((e) => e.url === "https://example.com/fr/a-propos")?.alternates?.languages.en).toBe("https://example.com/en/about");
      expect(entries.some((e) => e.url.includes("/cache"))).toBe(false);
      expect(entries.find((e) => e.url === "https://example.com/en/pricing")?.alternates).toBeUndefined();
      expect(entries.find((e) => e.url === "https://example.com/en/alone")?.alternates).toBeUndefined();
    }
  });

  it("finds a page's translations through the Server API and the SDK, without the page itself", async () => {
    const { server, http, admin } = await seeded();
    const page = (await admin.collection("pages").find({ where: { slug: { equals: "about" } }, limit: 1 }, { overrideAccess: true })).docs[0];
    for (const source of [server, http as any]) {
      const found = await findTranslations(source, lang as any, "pages", page);
      expect(found.map((d) => d.slug).sort()).toEqual(["a-propos"]);
    }
    expect(await findTranslations(server, lang as any, "pages", { id: "x", slug: "alone" })).toEqual([]);
    expect(await findTranslations(server, { collections: ["pages"] } as any, "pages", page)).toEqual([]);
    expect(await findTranslations(server, lang as any, "pages", undefined)).toEqual([]);
  });
});
