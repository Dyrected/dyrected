import type { ServerClient } from "@dyrected/core";
import { absoluteUrl, collectionSettings, pathFor } from "../shared/resolve.js";
import { hint } from "../shared/env.js";
import type { SeoOptions, SitemapEntry, SeoValue } from "../shared/types.js";

const PAGE_SIZE = 500;

function isDenied(error: unknown): boolean {
  const status = (error as { statusCode?: unknown } | null)?.statusCode;
  return status === 401 || status === 403;
}

/** The one thing of the SDK client that the sitemap needs. */
interface SdkReader {
  find(collection: string, args: { limit: number; page: number; depth: number }): Promise<unknown>;
}

/**
 * Where the sitemap reads documents from: a Server API client when your app hosts its own Dyrected, or an SDK
 * client when it talks to Dyrected over HTTP, for example on Dyrected Cloud.
 */
export type SitemapSource = ServerClient<any> | SdkReader;

async function readPage(source: SitemapSource, slug: string, page: number): Promise<{ docs: Array<Record<string, unknown>>; hasNextPage: boolean }> {
  const args = { limit: PAGE_SIZE, page, depth: 0 };
  const result = typeof (source as SdkReader).find === "function"
    ? await (source as SdkReader).find(slug, args)
    : await (source as any).collection(slug).find(args);
  return result as { docs: Array<Record<string, unknown>>; hasNextPage: boolean };
}

/**
 * Every page that should be in the sitemap. It reads as a visitor, so a document your access rules hide from
 * the public, such as a draft, is left out, and so is a whole collection visitors cannot read. A page the
 * editor marked "noindex" is left out too.
 *
 * @param source An SDK client (`createClient`) or a Server API client (`createServerClient`). With the Server
 * API, do not pass `overrideAccess`. With the SDK, use a client with no sign-in, so the sitemap lists what a
 * visitor can read.
 */
export async function sitemapEntries(source: SitemapSource, options: Pick<SeoOptions, "siteUrl" | "collections">): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = [];
  for (const [slug, settings] of Object.entries(collectionSettings(options))) {
    for (let page = 1; ; page++) {
      let result;
      try {
        result = await readPage(source, slug, page);
      } catch (error) {
        // A collection visitors may not read has nothing public to list, which is right, but say so.
        if (isDenied(error)) {
          hint(`denied:${slug}`, `"${slug}" is not in the sitemap because visitors cannot read it. Give it a public read rule, or use a client that can read it, if its pages should be listed.`);
          break;
        }
        throw error;
      }
      for (const doc of result.docs) {
        const seo = (doc.seo ?? {}) as SeoValue;
        if (seo.noindex === true) continue;
        const path = typeof seo.canonicalUrl === "string" && seo.canonicalUrl ? seo.canonicalUrl : pathFor(doc, settings);
        if (path === undefined) continue;
        const updated = doc.updatedAt;
        entries.push({ url: absoluteUrl(options.siteUrl, path), lastModified: typeof updated === "string" ? updated : undefined });
      }
      if (!result.hasNextPage) break;
    }
  }
  if (entries.length === 0) hint("empty", "The sitemap is empty. Check that your collections have a public read rule and that their pages are published.");
  return entries;
}
