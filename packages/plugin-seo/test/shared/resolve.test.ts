import { afterEach, describe, expect, it, vi } from "vitest";
import { resetHints } from "../../src/shared/env.js";
import { AI_CRAWLERS, alternatesFor, buildRobotsTxt, buildSitemapXml, collectionSettings, createSeo, pathFor, resolveSeo, toNextMetadata, toNuxtLinks, toNuxtSeoMeta, truncate } from "../../src/shared/index.js";

const site = { siteUrl: "https://example.com/", siteName: "Acme", indexable: true };

describe("resolveSeo", () => {
  it("uses the editor's fields first and the document's own after", () => {
    const own = resolveSeo({ title: "About", slug: "about", summary: "Who we are" }, { descriptionField: "summary" }, site);
    expect(own).toMatchObject({ pageTitle: "About", title: "About | Acme", description: "Who we are", url: "https://example.com/about", noindex: false });
    const edited = resolveSeo({ title: "About", slug: "about", seo: { metaTitle: "About Acme", metaDescription: "Hi", noindex: true } }, {}, site);
    expect(edited).toMatchObject({ title: "About Acme | Acme", description: "Hi", noindex: true });
  });

  it("builds the address from the path, encodes values, and prefers a canonical address", () => {
    expect(resolveSeo({ title: "T", slug: "a b" }, { path: "/blog/{slug}" }, site).url).toBe("https://example.com/blog/a%20b");
    expect(resolveSeo({ title: "T", slug: "x", seo: { canonicalUrl: "https://other.com/x" } }, {}, site).url).toBe("https://other.com/x");
    expect(resolveSeo({ title: "T", seo: { canonicalUrl: "/x" } }, {}, site).url).toBe("https://example.com/x");
  });

  it("serves the home page at the root", () => {
    expect(resolveSeo({ title: "Home", slug: "home" }, { homeSlug: "home" }, site).url).toBe("https://example.com/");
    expect(resolveSeo({ title: "About", slug: "about" }, { homeSlug: "home" }, site).url).toBe("https://example.com/about");
  });

  it("makes the social image absolute from a populated image, a string, or the fallback field", () => {
    expect(resolveSeo({ title: "T", slug: "a", seo: { image: { url: "/m/a.png" } } }, {}, site).image).toBe("https://example.com/m/a.png");
    expect(resolveSeo({ title: "T", slug: "a", hero: "https://cdn.x/h.png" }, { imageField: "hero" }, site).image).toBe("https://cdn.x/h.png");
    expect(resolveSeo({ title: "T", slug: "a" }, {}, site).image).toBeUndefined();
  });

  it("supports a custom template and no site name", () => {
    expect(resolveSeo({ title: "T", slug: "a" }, {}, { siteUrl: "https://e.com", titleTemplate: "%s — Blog" }).title).toBe("T — Blog");
    expect(resolveSeo({ title: "T", slug: "a" }, {}, { siteUrl: "https://e.com" }).title).toBe("T");
  });

  it("falls back to the site name when the page has no title", () => {
    expect(resolveSeo({ slug: "a" }, {}, site).title).toBe("Acme");
  });
});

describe("collectionSettings", () => {
  it("fills defaults for a list and keeps per-collection settings", () => {
    expect(collectionSettings({ collections: ["pages"] })).toEqual({ pages: { path: "/{slug}", titleField: "title" } });
    expect(collectionSettings({ collections: { posts: { path: "/blog/{slug}" } } }).posts).toMatchObject({ path: "/blog/{slug}", titleField: "title" });
  });
});

describe("adapters", () => {
  const seo = resolveSeo({ title: "T", slug: "a", seo: { image: "/i.png", noindex: true } }, {}, site);
  it("shapes Next.js metadata", () => {
    const meta = toNextMetadata(seo);
    expect(meta.title).toEqual({ absolute: "T | Acme" });
    expect(meta.alternates.canonical).toBe("https://example.com/a");
    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(meta.openGraph.images).toEqual(["https://example.com/i.png"]);
    expect(meta.twitter.card).toBe("summary_large_image");
  });
  it("shapes Nuxt useSeoMeta input", () => {
    const meta = toNuxtSeoMeta(seo);
    expect(meta).toMatchObject({ robots: "noindex, nofollow", ogImage: "https://example.com/i.png", twitterCard: "summary_large_image" });
    expect(toNuxtSeoMeta(resolveSeo({ title: "T", slug: "a" }, {}, site))).toMatchObject({ robots: undefined, twitterCard: "summary" });
  });
});

describe("sitemap and robots", () => {
  it("escapes addresses and writes lastmod", () => {
    const xml = buildSitemapXml([{ url: "https://e.com/a?x=1&y=2", lastModified: "2026-01-01T00:00:00Z" }]);
    expect(xml).toContain("<loc>https://e.com/a?x=1&amp;y=2</loc>");
    expect(xml).toContain("<lastmod>2026-01-01T00:00:00Z</lastmod>");
  });
  it("writes robots.txt for the default, a disallow list, and a blocked site", () => {
    expect(buildRobotsTxt(undefined, "https://e.com/sitemap.xml")).toBe("User-agent: *\nAllow: /\n\nSitemap: https://e.com/sitemap.xml\n");
    expect(buildRobotsTxt({ disallow: ["/admin"] }, "s")).toContain("Disallow: /admin");
    expect(buildRobotsTxt({ blockAll: true }, "s")).toBe("User-agent: *\nDisallow: /\n");
  });

  it("blocks everything, and leaves out the sitemap line, when the site is not indexable", () => {
    expect(buildRobotsTxt({ disallow: ["/admin"] }, "https://e.com/sitemap.xml", false)).toBe("User-agent: *\nDisallow: /\n");
  });

  it("writes allow rules, named crawler groups and the AI crawler list", () => {
    const text = buildRobotsTxt({ disallow: ["/private"], allow: ["/private/open"], blockAiCrawlers: true, groups: [{ userAgent: ["Bingbot"], disallow: ["/beta"] }] }, "https://e.com/sitemap.xml");
    expect(text).toContain("User-agent: *\nAllow: /private/open\nDisallow: /private");
    for (const bot of AI_CRAWLERS) expect(text).toContain(`User-agent: ${bot}`);
    expect(text).toContain("User-agent: Bingbot\nDisallow: /beta");
    expect(text.trimEnd().endsWith("Sitemap: https://e.com/sitemap.xml")).toBe(true);
  });
});

describe("truncate", () => {
  it("cuts with an ellipsis only when too long", () => {
    expect(truncate("short", 10)).toBe("short");
    expect(truncate("a".repeat(70), 60)).toHaveLength(60);
    expect(truncate("a".repeat(70), 60).endsWith("…")).toBe(true);
  });
});

describe("an image that is not an address", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHints();
  });

  it("is ignored with a hint, instead of becoming a made-up address", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NODE_ENV", "development");
    const out = resolveSeo({ title: "T", slug: "a", seo: { image: "img_a1b2c3" } }, {}, site);
    expect(out.image).toBeUndefined();
    expect(warn.mock.calls.flat().join(" ")).toContain("depth: 1");
    vi.unstubAllEnvs();
  });

  it("still accepts full addresses, protocol-relative ones and paths", () => {
    expect(resolveSeo({ title: "T", slug: "a", seo: { image: "//cdn.x/i.png" } }, {}, site).image).toBe("https://cdn.x/i.png");
    expect(resolveSeo({ title: "T", slug: "a", seo: { image: "/i.png" } }, {}, site).image).toBe("https://example.com/i.png");
  });
});

describe("indexable", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  const doc = { title: "T", slug: "a" };

  it("is off outside production by default, and follows VERCEL_ENV when it is set", () => {
    const base = { siteUrl: "https://e.com" };
    vi.stubEnv("NODE_ENV", "development");
    expect(resolveSeo(doc, {}, base).noindex).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(resolveSeo(doc, {}, base).noindex).toBe(false);
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(resolveSeo(doc, {}, base).noindex).toBe(true);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(resolveSeo(doc, {}, base).noindex).toBe(false);
  });

  it("can be forced on or off", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(resolveSeo(doc, {}, { siteUrl: "https://e.com", indexable: true }).noindex).toBe(false);
    vi.stubEnv("NODE_ENV", "production");
    expect(resolveSeo(doc, {}, { siteUrl: "https://e.com", indexable: false }).noindex).toBe(true);
  });
});

describe("createSeo", () => {
  const seo = createSeo({ siteUrl: "https://example.com", siteName: "Acme", indexable: true, collections: { pages: { homeSlug: "home" }, posts: { path: "/blog/{slug}" } } });

  it("gives Next.js, Nuxt and plain results from the collection name", () => {
    const page = { title: "About", slug: "about", seo: { metaDescription: "Hi" } };
    expect(seo.resolve("posts", { title: "P", slug: "p" }).url).toBe("https://example.com/blog/p");
    expect(seo.next("pages", page).title).toEqual({ absolute: "About | Acme" });
    expect(seo.nuxt("pages", page)).toMatchObject({ title: "About | Acme", description: "Hi" });
    expect(seo.resolve("pages", { title: "Home", slug: "home" }).url).toBe("https://example.com/");
  });

  it("works when the document was not found, and keeps working when its methods are pulled out", () => {
    const { next } = seo;
    expect(next("pages", undefined).title).toEqual({ absolute: "Acme" });
    expect(seo.nuxt("pages", null)).toMatchObject({ title: "Acme" });
  });

  it("accepts documents typed as interfaces, and says which collections exist when the name is wrong", () => {
    interface Page { title: string; slug: string }
    const typed: Page = { title: "T", slug: "t" };
    expect(seo.resolve("pages", typed).pageTitle).toBe("T");
    // @ts-expect-error "nope" is not one of this site's collections
    expect(() => seo.resolve("nope", typed)).toThrow(/Known collections: pages, posts/);
  });

  it("gives a base for the Next.js layout and a robots.txt that follows indexable", () => {
    expect(seo.base.metadataBase.href).toBe("https://example.com/");
    expect(seo.robotsTxt()).toContain("Sitemap: https://example.com/sitemap.xml");
    expect(createSeo({ siteUrl: "https://example.com", indexable: false, collections: ["pages"] }).robotsTxt()).toBe("User-agent: *\nDisallow: /\n");
  });
});

describe("site settings", () => {
  const doc = { title: "About", slug: "about" };
  const settings = { siteName: "Acme Co", titleTemplate: "%s :: Acme Co", defaultDescription: "Default words", defaultImage: { url: "/d.png" }, twitterHandle: "acme" };

  it("fill in what the page and the collection leave empty, and beat the code options", () => {
    const out = resolveSeo(doc, {}, site, settings);
    expect(out).toMatchObject({ title: "About :: Acme Co", siteName: "Acme Co", description: "Default words", image: "https://example.com/d.png", twitterSite: "@acme" });
  });

  it("lose to the page's own fields and the collection's fields", () => {
    const out = resolveSeo({ ...doc, summary: "Collection words", seo: { metaDescription: "Page words", image: "/p.png" } }, { descriptionField: "summary" }, site, settings);
    expect(out.description).toBe("Page words");
    expect(out.image).toBe("https://example.com/p.png");
    expect(resolveSeo({ ...doc, summary: "Collection words" }, { descriptionField: "summary" }, site, settings).description).toBe("Collection words");
  });

  it("leave the code options alone when nothing was saved", () => {
    expect(resolveSeo(doc, {}, site, {}).title).toBe("About | Acme");
    expect(resolveSeo(doc, {}, site, null).title).toBe("About | Acme");
  });

  it("let editors block search engines for the whole site", () => {
    expect(resolveSeo(doc, {}, site, { blockSearchEngines: true }).noindex).toBe(true);
  });

  it("flow through createSeo into the tags, and into robots.txt", () => {
    const seo = createSeo({ siteUrl: "https://example.com", siteName: "Acme", indexable: true, robots: { disallow: ["/admin"] }, collections: ["pages"] });
    expect(seo.next("pages", doc, { settings }).twitter.site).toBe("@acme");
    expect(seo.nuxt("pages", doc, { settings })).toMatchObject({ twitterSite: "@acme", title: "About :: Acme Co" });
    const text = seo.robotsTxt({ disallow: [{ path: "/private" }, { path: "" }], blockAiCrawlers: true });
    expect(text).toContain("Disallow: /admin\nDisallow: /private");
    expect(text).toContain("User-agent: GPTBot");
    expect(seo.robotsTxt({ blockSearchEngines: true })).toBe("User-agent: *\nDisallow: /\n");
    expect(seo.robotsTxt()).toContain("Sitemap: https://example.com/sitemap.xml");
  });
});

describe("structured data", () => {
  const seo = createSeo({
    siteUrl: "https://example.com",
    siteName: "Acme",
    indexable: true,
    collections: { pages: { homeSlug: "home" }, posts: { path: "/blog/{slug}", schema: "BlogPosting", authorField: "author", descriptionField: "excerpt" } },
  });
  const settings = { organization: { name: "Acme Inc", logo: { url: "/logo.png" }, sameAs: [{ url: "https://x.com/acme" }, { url: "" }] } };
  const post = { title: "Hello", slug: "hello", excerpt: "A post", author: { name: "Ada" }, createdAt: "2026-01-02T03:04:05Z", updatedAt: "2026-02-03T00:00:00Z", seo: { image: "/hero.png" } };

  it("writes the organisation and website only on the home page", () => {
    const home = seo.jsonLd("pages", { title: "Home", slug: "home" }, { settings });
    expect(home.map((n) => n["@type"])).toEqual(["Organization", "WebSite", "WebPage"]);
    expect(home[0]).toMatchObject({ "@id": "https://example.com/#organization", name: "Acme Inc", logo: "https://example.com/logo.png", sameAs: ["https://x.com/acme"] });
    expect(home[1]).toMatchObject({ publisher: { "@id": "https://example.com/#organization" } });
    expect(seo.jsonLd("pages", { title: "About", slug: "about" }).map((n) => n["@type"])).toEqual(["WebPage", "BreadcrumbList"]);
  });

  it("describes an article with its author, dates, image and publisher", () => {
    const [article, crumbs] = seo.jsonLd("posts", post, { settings });
    expect(article).toMatchObject({
      "@type": "BlogPosting",
      headline: "Hello",
      description: "A post",
      image: ["https://example.com/hero.png"],
      datePublished: "2026-01-02T03:04:05.000Z",
      dateModified: "2026-02-03T00:00:00.000Z",
      author: { "@type": "Person", name: "Ada" },
      publisher: { "@id": "https://example.com/#organization" },
      mainEntityOfPage: { "@type": "WebPage", "@id": "https://example.com/blog/hello" },
    });
    expect(crumbs).toEqual({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://example.com/" },
        { "@type": "ListItem", position: 2, name: "Blog", item: "https://example.com/blog" },
        { "@type": "ListItem", position: 3, name: "Hello", item: "https://example.com/blog/hello" },
      ],
    });
  });

  it("leaves out what it does not know, and breadcrumbs when switched off", () => {
    const bare = createSeo({ siteUrl: "https://example.com", indexable: true, collections: { posts: { path: "/blog/{slug}", schema: "Article", breadcrumbs: false } } });
    const nodes = bare.jsonLd("posts", { title: "Hello", slug: "hello" });
    expect(nodes).toHaveLength(1);
    expect(Object.keys(nodes[0]!)).not.toEqual(expect.arrayContaining(["author", "datePublished", "publisher", "image"]));
  });

  it("makes script text that cannot close the script tag", () => {
    const text = seo.jsonLdScript("posts", { ...post, title: "</script><script>alert(1)</script>" });
    expect(text).not.toContain("</script>");
    expect(text).toContain("\\u003c/script>");
    expect(JSON.parse(text)["@graph"][0].headline).toBe("</script><script>alert(1)</script>");
    expect(JSON.parse(text)["@context"]).toBe("https://schema.org");
  });
});

describe("alternate languages", () => {
  const i18n = { locales: ["en", "fr", "pt-BR"], defaultLocale: "en" };
  const options = { siteUrl: "https://example.com", siteName: "Acme", indexable: true, i18n, collections: { pages: { path: "/{locale}/{slug}", homeSlug: "home" } } };
  const seo = createSeo(options);
  const en = { title: "About", slug: "about", locale: "en", translationKey: "about" };
  const fr = { title: "À propos", slug: "a-propos", locale: "fr", translationKey: "about" };
  const pt = { title: "Sobre", slug: "sobre", locale: "pt-BR", translationKey: "about" };

  it("puts the language in the path, and leaves it out for the default language when asked", () => {
    expect(pathFor(fr, { path: "/{locale}/{slug}" }, i18n)).toBe("/fr/a-propos");
    expect(pathFor(en, { path: "/{locale}/{slug}" }, i18n)).toBe("/en/about");
    expect(pathFor(en, { path: "/{locale}/{slug}" }, { ...i18n, prefixDefaultLocale: false })).toBe("/about");
    expect(pathFor(fr, { path: "/{locale}/{slug}" }, { ...i18n, prefixDefaultLocale: false })).toBe("/fr/a-propos");
  });

  it("serves a translated home page at the language's root", () => {
    const home = { title: "Home", slug: "home" };
    expect(pathFor({ ...home, locale: "fr" }, { path: "/{locale}/{slug}", homeSlug: "home" }, i18n)).toBe("/fr");
    expect(pathFor({ ...home, locale: "en" }, { path: "/{locale}/{slug}", homeSlug: "home" }, { ...i18n, prefixDefaultLocale: false })).toBe("/");
    expect(pathFor({ ...home, locale: "fr" }, { path: "/{slug}", homeSlug: "home" }, i18n)).toBe("/");
  });

  it("treats a missing or unknown language as the default", () => {
    expect(resolveSeo({ title: "T", slug: "t" }, { path: "/{locale}/{slug}" }, options).locale).toBe("en");
    expect(resolveSeo({ title: "T", slug: "t", locale: "de" }, { path: "/{locale}/{slug}" }, options).url).toBe("https://example.com/en/t");
  });

  it("lists every version once, in the order of the languages, with x-default", () => {
    const alternates = alternatesFor(fr, [pt, en], { path: "/{locale}/{slug}" }, options);
    expect(alternates).toEqual([
      { hreflang: "en", url: "https://example.com/en/about" },
      { hreflang: "fr", url: "https://example.com/fr/a-propos" },
      { hreflang: "pt-BR", url: "https://example.com/pt-BR/sobre" },
      { hreflang: "x-default", url: "https://example.com/en/about" },
    ]);
  });

  it("gives nothing for a page with no translations, or a site with no languages", () => {
    expect(alternatesFor(en, [], { path: "/{locale}/{slug}" }, options)).toEqual([]);
    expect(alternatesFor(en, [fr], { path: "/{slug}" }, { siteUrl: "https://example.com" })).toEqual([]);
  });

  it("lets the page itself win when two documents claim the same language, and honours canonical addresses", () => {
    const clash = { ...fr, slug: "autre", locale: "en" };
    const alternates = alternatesFor(en, [clash, fr], { path: "/{locale}/{slug}" }, options);
    expect(alternates.find((a) => a.hreflang === "en")?.url).toBe("https://example.com/en/about");
    const canonical = { ...fr, seo: { canonicalUrl: "/fr/canon" } };
    expect(alternatesFor(en, [canonical], { path: "/{locale}/{slug}" }, options).find((a) => a.hreflang === "fr")?.url).toBe("https://example.com/fr/canon");
  });

  it("flows into Next.js metadata, Nuxt links and the language tag", () => {
    const next = seo.next("pages", fr, { translations: [en, pt] });
    expect(next.alternates.languages).toEqual({ en: "https://example.com/en/about", fr: "https://example.com/fr/a-propos", "pt-BR": "https://example.com/pt-BR/sobre", "x-default": "https://example.com/en/about" });
    expect(next.alternates.canonical).toBe("https://example.com/fr/a-propos");
    expect(next.openGraph.locale).toBe("fr");
    expect(seo.next("pages", en).alternates.languages).toBeUndefined();
    const head = seo.nuxtHead("pages", fr, { translations: [en] });
    expect(head.link).toEqual([
      { rel: "canonical", href: "https://example.com/fr/a-propos" },
      { rel: "alternate", hreflang: "en", href: "https://example.com/en/about" },
      { rel: "alternate", hreflang: "fr", href: "https://example.com/fr/a-propos" },
      { rel: "alternate", hreflang: "x-default", href: "https://example.com/en/about" },
    ]);
    expect(head.script[0]!.type).toBe("application/ld+json");
    expect(JSON.parse(head.script[0]!.innerHTML)["@graph"][0].inLanguage).toBe("fr");
    expect(seo.nuxt("pages", fr)).toMatchObject({ ogLocale: "fr" });
    expect(toNuxtLinks(seo.resolve("pages", en))).toEqual([{ rel: "canonical", href: "https://example.com/en/about" }]);
  });

  it("writes hreflang links in the sitemap, and only declares the namespace when it needs it", () => {
    const xml = buildSitemapXml([{ url: "https://e.com/en/a", alternates: { languages: { en: "https://e.com/en/a", fr: "https://e.com/fr/a&b" } } }]);
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    expect(xml).toContain('<xhtml:link rel="alternate" hreflang="fr" href="https://e.com/fr/a&amp;b"/>');
    expect(buildSitemapXml([{ url: "https://e.com/a" }])).not.toContain("xhtml");
  });
});
