import { describe, expect, it } from "vitest";
import { buildRobotsTxt, buildSitemapXml, collectionSettings, resolveSeo, toNextMetadata, toNuxtSeoMeta, truncate } from "../../src/shared/index.js";

const site = { siteUrl: "https://example.com/", siteName: "Acme" };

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
    expect(buildRobotsTxt({ blockAll: true }, "s")).toContain("Disallow: /\n");
  });
});

describe("truncate", () => {
  it("cuts with an ellipsis only when too long", () => {
    expect(truncate("short", 10)).toBe("short");
    expect(truncate("a".repeat(70), 60)).toHaveLength(60);
    expect(truncate("a".repeat(70), 60).endsWith("…")).toBe(true);
  });
});
