import { toNextMetadata, toNuxtSeoMeta } from "./adapters.js";
import { isIndexable } from "./env.js";
import { absoluteUrl, collectionSettings, resolveSeo } from "./resolve.js";
import { buildRobotsTxt } from "./sitemap.js";
import type { ResolvedSeo, SeoOptions } from "./types.js";

/** The slugs you can pass to a {@link createSeo} helper: the keys of your own `collections` option. */
export type SeoCollection<TOptions extends Pick<SeoOptions, "collections">> =
  TOptions["collections"] extends readonly (infer Slug)[] ? Slug & string : keyof TOptions["collections"] & string;

/**
 * Binds your SEO options once, so a page needs one short call instead of three nested ones.
 *
 * ```ts
 * export const seo = createSeo(seoOptions);
 * // Nuxt:    useSeoMeta(seo.nuxt("pages", page));
 * // Next.js: return seo.next("pages", page);
 * ```
 *
 * Each method takes the collection's slug and the document, or nothing for the document when it was not found,
 * in which case the site's own name and address are used.
 */
export function createSeo<const TOptions extends SeoOptions>(options: TOptions) {
  const settings = collectionSettings(options);
  const lookup = (collection: string) => {
    const found = settings[collection];
    if (!found) throw new Error(`createSeo does not know the collection "${collection}". Known collections: ${Object.keys(settings).join(", ")}.`);
    return found;
  };
  const indexable = isIndexable(options.indexable);

  // Plain functions, not methods, so `const { next } = seo` keeps working.
  const resolve = (collection: SeoCollection<TOptions>, doc?: object | null): ResolvedSeo => resolveSeo(doc ?? {}, lookup(collection), options);

  return {
    /** Everything worked out for one document, to build your own tags from. */
    resolve,
    /** What to return from Next.js `generateMetadata`. */
    next: (collection: SeoCollection<TOptions>, doc?: object | null) => toNextMetadata(resolve(collection, doc)),
    /** What to give Nuxt's `useSeoMeta`. */
    nuxt: (collection: SeoCollection<TOptions>, doc?: object | null) => toNuxtSeoMeta(resolve(collection, doc)),
    /**
     * Put this in your Next.js root layout's `metadata`, so relative image and canonical addresses resolve
     * against your site: `export const metadata = { ...seo.base, … }`.
     */
    base: { metadataBase: new URL(absoluteUrl(options.siteUrl, "/")) },
    /** The text of `robots.txt`. A site that is not indexable (see the `indexable` option) is blocked entirely. */
    robotsTxt: (): string => buildRobotsTxt(options.robots, absoluteUrl(options.siteUrl, "/sitemap.xml"), indexable),
    /** Whether search engines may index this site right now. */
    indexable,
  };
}
