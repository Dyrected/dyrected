import { describe, expect, it } from "vitest";
import { createDyrectedApp } from "../core/src/app.js";
import { createServerClient } from "../core/src/server-client.js";
import { defineConfig } from "../core/src/index.js";
import { createClient } from "../sdk/src/index.js";
import { createSeo, findTranslations, loadSeoSettings, seoPlugin, sitemapEntries } from "../plugin-seo/src/server/index.js";
import type { DatabaseAdapter } from "@dyrected/core";

const seoOptions = {
  siteUrl: "https://example.com",
  siteName: "Acme",
  indexable: true,
  i18n: { locales: ["en", "fr"], defaultLocale: "en" },
  collections: { e2e_seo_pages: { path: "/{locale}/{slug}" } },
} as const;

/**
 * Runs the SEO plugin on a real database adapter: the site settings global, the sitemap with `hreflang` links
 * and the translation lookup, through the Server API and through the SDK over HTTP.
 *
 * The translation lookup filters on a top-level text field, and the sitemap reads whole collections page by
 * page, so both are worth checking on each database instead of only on the in-memory one.
 */
export function runSeoPluginE2E(
  name: string,
  createAdapter: () => DatabaseAdapter | Promise<DatabaseAdapter>,
  options: { skip?: boolean } = {},
) {
  const suite = options.skip ? describe.skip : describe;
  const trusted = { overrideAccess: true };

  suite(`${name} SEO plugin (end to end)`, () => {
    async function setup() {
      const config = defineConfig({
        db: await createAdapter(),
        collections: [
          { slug: "media", access: { read: "true" }, fields: [{ name: "alt", type: "text" }] },
          {
            slug: "e2e_seo_pages",
            access: { read: "true" },
            fields: [
              { name: "title", type: "text" },
              { name: "slug", type: "text" },
            ],
          },
        ],
        plugins: [seoPlugin(seoOptions as any)],
      } as any);
      const admin: any = createServerClient(config as any, { allowOverrideAccess: true });
      const pages = admin.collection("e2e_seo_pages");
      // The database is shared between runs, so start from nothing.
      for (const page of (await pages.find({ limit: 1000 }, trusted)).docs) await pages.delete(page.id, { permanent: true }, trusted);
      const make = (data: object) => pages.create(data, trusted);
      await make({ title: "About", slug: "about", locale: "en", translationKey: "about" });
      await make({ title: "À propos", slug: "a-propos", locale: "fr", translationKey: "about" });
      await make({ title: "Hidden", slug: "cache", locale: "fr", translationKey: "about", seo: { noindex: true } });
      await make({ title: "Alone", slug: "alone", locale: "en", translationKey: "alone" });
      const app = await createDyrectedApp(config as any);
      const http = createClient({ baseUrl: "http://cms.test", fetch: ((input: any, init: any) => app.fetch(new Request(input, init))) as typeof fetch });
      return { admin, pages, server: createServerClient(config as any), http: http as any };
    }

    it("lists the pages with hreflang links, leaving out hidden pages, through both clients", async () => {
      const { server, http } = await setup();
      for (const source of [server, http]) {
        const entries = await sitemapEntries(source, seoOptions as any);
        expect(entries.map((e) => e.url).sort()).toEqual(["https://example.com/en/about", "https://example.com/en/alone", "https://example.com/fr/a-propos"]);
        expect(entries.find((e) => e.url.endsWith("/en/about"))?.alternates?.languages).toEqual({
          en: "https://example.com/en/about",
          fr: "https://example.com/fr/a-propos",
          "x-default": "https://example.com/en/about",
        });
        expect(entries.find((e) => e.url.endsWith("/en/alone"))?.alternates).toBeUndefined();
      }
    });

    it("finds a page's translations by its key on this database", async () => {
      const { server, http, pages } = await setup();
      const about = (await pages.find({ where: { slug: { equals: "about" } }, limit: 1 }, trusted)).docs[0];
      for (const source of [server, http]) {
        const found = await findTranslations(source, seoOptions as any, "e2e_seo_pages", about);
        expect(found.map((d) => d.slug)).toEqual(["a-propos"]);
      }
    });

    it("keeps the site settings saved on this database and uses them in the tags", async () => {
      const { admin, server, http } = await setup();
      await admin.global("seo_settings").update(
        { siteName: "Saved Co", titleTemplate: "%s · Saved Co", twitterHandle: "saved", blockAiCrawlers: true, disallow: [{ path: "/private" }], organization: { name: "Saved Inc", sameAs: [{ url: "https://x.com/saved" }] } },
        trusted,
      );
      const seo = createSeo(seoOptions as any);
      for (const source of [server, http]) {
        const settings = await loadSeoSettings(source);
        expect(settings).toMatchObject({ siteName: "Saved Co", twitterHandle: "saved", disallow: [{ path: "/private" }], organization: { name: "Saved Inc" } });
        const tags = (seo as any).nuxt("e2e_seo_pages", { title: "About", slug: "about", locale: "en" }, { settings });
        expect(tags).toMatchObject({ title: "About · Saved Co", twitterSite: "@saved" });
        expect(seo.robotsTxt(settings)).toContain("Disallow: /private");
        expect(seo.robotsTxt(settings)).toContain("User-agent: GPTBot");
      }
    });
  });
}
