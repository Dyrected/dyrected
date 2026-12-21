import { alternatesFor, collectionSettings, urlFor } from "../shared/resolve.js";
import { hint } from "../shared/env.js";
import type { SeoOptions, SitemapEntry, SeoValue } from "../shared/types.js";
import { isDenied, readPage, type ContentSource } from "./read.js";

const PAGE_SIZE = 500;

type Doc = Record<string, unknown>;

/** Every document of a collection that visitors can read, or `undefined` when they may not read it. */
async function readAll(source: ContentSource, slug: string): Promise<Doc[] | undefined> {
  const docs: Doc[] = [];
  for (let page = 1; ; page++) {
    let result;
    try {
      result = await readPage(source, slug, { limit: PAGE_SIZE, page, depth: 0 });
    } catch (error) {
      // A collection visitors may not read has nothing public to list, which is right, but say so.
      if (isDenied(error)) {
        hint(`denied:${slug}`, `"${slug}" is not in the sitemap because visitors cannot read it. Give it a public read rule, or use a client that can read it, if its pages should be listed.`);
        return undefined;
      }
      throw error;
    }
    docs.push(...result.docs);
    if (!result.hasNextPage) return docs;
  }
}

/**
 * Every page that should be in the sitemap. It reads as a visitor, so a document your access rules hide from
 * the public, such as a draft, is left out, and so is a whole collection visitors cannot read. A page the
 * editor marked "noindex" is left out too.
 *
 * With `i18n` set, each page also lists its translations, so the sitemap carries the `hreflang` links.
 *
 * @param source An SDK client (`createClient`) or a Server API client (`createServerClient`). With the Server
 * API, do not pass `overrideAccess`. With the SDK, use a client with no sign-in, so the sitemap lists what a
 * visitor can read.
 */
export async function sitemapEntries(source: ContentSource, options: Pick<SeoOptions, "siteUrl" | "collections" | "i18n">): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = [];
  const keyField = options.i18n?.translationKeyField ?? "translationKey";
  for (const [slug, settings] of Object.entries(collectionSettings(options))) {
    const found = await readAll(source, slug);
    if (!found) continue;
    const indexed = found.filter((doc) => ((doc.seo ?? {}) as SeoValue).noindex !== true);

    // Translations are the pages that share a key, so group them once instead of searching for each page.
    const groups = new Map<string, Doc[]>();
    for (const doc of options.i18n ? indexed : []) {
      const key = doc[keyField];
      if (typeof key === "string" && key) groups.set(key, [...(groups.get(key) ?? []), doc]);
    }

    for (const doc of indexed) {
      const key = doc[keyField];
      const siblings = typeof key === "string" ? (groups.get(key) ?? []).filter((other) => other !== doc) : [];
      const alternates = alternatesFor(doc, siblings, settings, options);
      const updated = doc.updatedAt;
      entries.push({
        url: urlFor(doc, settings, options),
        lastModified: typeof updated === "string" ? updated : undefined,
        alternates: alternates.length > 0 ? { languages: Object.fromEntries(alternates.map((alternate) => [alternate.hreflang, alternate.url])) } : undefined,
      });
    }
  }
  if (entries.length === 0) hint("empty", "The sitemap is empty. Check that your collections have a public read rule and that their pages are published.");
  return entries;
}
