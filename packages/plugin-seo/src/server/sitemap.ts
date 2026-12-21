import type { ServerClient } from "@dyrected/core";
import { absoluteUrl, collectionSettings, fillPath } from "../shared/resolve.js";
import type { SeoOptions, SitemapEntry, SeoValue } from "../shared/types.js";

const PAGE_SIZE = 500;

function isDenied(error: unknown): boolean {
  const status = (error as { statusCode?: unknown } | null)?.statusCode;
  return status === 401 || status === 403;
}

/**
 * Every page that should be in the sitemap. It reads as a visitor with no sign-in, so a document your access
 * rules hide from the public, such as a draft, is left out, and so is a whole collection visitors cannot read. A page the editor marked "noindex" is left out too.
 *
 * @param server A client from `createServerClient`. Do not give it `overrideAccess`.
 */
export async function sitemapEntries(server: ServerClient<any>, options: Pick<SeoOptions, "siteUrl" | "collections">): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = [];
  for (const [slug, settings] of Object.entries(collectionSettings(options))) {
    for (let page = 1; ; page++) {
      let result;
      try {
        result = await (server as any).collection(slug).find({ limit: PAGE_SIZE, page, depth: 0 });
      } catch (error) {
        // A collection visitors may not read has nothing public to list.
        if (isDenied(error)) break;
        throw error;
      }
      for (const doc of result.docs as Array<Record<string, unknown>>) {
        const seo = (doc.seo ?? {}) as SeoValue;
        if (seo.noindex === true) continue;
        const path = typeof seo.canonicalUrl === "string" && seo.canonicalUrl ? seo.canonicalUrl : fillPath(settings.path, doc);
        if (path === undefined) continue;
        const updated = doc.updatedAt;
        entries.push({ url: absoluteUrl(options.siteUrl, path), lastModified: typeof updated === "string" ? updated : undefined });
      }
      if (!result.hasNextPage) break;
    }
  }
  return entries;
}
