import { collectionSettings } from "../shared/resolve.js";
import type { SeoOptions } from "../shared/types.js";
import { isDenied, readPage, type ContentSource } from "./read.js";

/**
 * The other language versions of one page: the documents in the same collection that share its translation key.
 * Pass the result as `translations` to the `createSeo` methods. Pages hidden from search engines are left out. It returns nothing when the site has no `i18n`
 * set up, when the page has no key, or when the translations cannot be read.
 *
 * @example
 * const translations = await findTranslations(client, seoOptions, "pages", page);
 * return seo.next("pages", page, { settings, translations });
 */
export async function findTranslations(
  source: ContentSource,
  options: Pick<SeoOptions, "collections" | "i18n">,
  collection: string,
  document: object | null | undefined,
): Promise<Array<Record<string, unknown>>> {
  if (!options.i18n || !document || !collectionSettings(options)[collection]) return [];
  const doc = document as Record<string, unknown>;
  const field = options.i18n.translationKeyField ?? "translationKey";
  const key = doc[field];
  if (typeof key !== "string" || !key) return [];
  try {
    const { docs } = await readPage(source, collection, { where: { [field]: { equals: key } }, limit: 100, depth: 0 });
    // A page hidden from search engines is not offered as an alternate, the same as in the sitemap.
    return docs.filter((other) => other.id !== doc.id && (other.seo as { noindex?: boolean } | undefined)?.noindex !== true);
  } catch (error) {
    if (isDenied(error)) return [];
    throw error;
  }
}
