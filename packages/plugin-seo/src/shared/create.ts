import { toNextMetadata, toNuxtLinks, toNuxtSeoMeta } from "./adapters.js";
import { isIndexable } from "./env.js";
import { buildJsonLd, jsonLdScript } from "./jsonld.js";
import { absoluteUrl, collectionSettings, resolveSeo } from "./resolve.js";
import { buildRobotsTxt } from "./sitemap.js";
import type { ResolvedSeo, RobotsOptions, SeoContext, SeoOptions, SeoSettings } from "./types.js";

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
 * in which case the site's own name and address are used. A third argument, `{ settings }`, adds what editors
 * saved in the site settings.
 */
export function createSeo<const TOptions extends SeoOptions>(options: TOptions) {
  const settings = collectionSettings(options);
  const lookup = (collection: string) => {
    const found = settings[collection];
    if (!found) throw new Error(`createSeo does not know the collection "${collection}". Known collections: ${Object.keys(settings).join(", ")}.`);
    return found;
  };
  const indexable = isIndexable(options.indexable);
  /** Robots rules from your options and the site settings together. */
  const robotsFor = (settings?: SeoSettings | null): RobotsOptions => ({
    ...options.robots,
    disallow: [...(options.robots?.disallow ?? []), ...(settings?.disallow ?? []).map((row) => row.path ?? "").filter(Boolean)],
    blockAiCrawlers: options.robots?.blockAiCrawlers || settings?.blockAiCrawlers === true,
  });

  // Plain functions, not methods, so `const { next } = seo` keeps working.
  const resolve = (collection: SeoCollection<TOptions>, doc?: object | null, context?: SeoContext): ResolvedSeo =>
    resolveSeo(doc ?? {}, lookup(collection), options, context?.settings, context?.translations);

  return {
    /** Everything worked out for one document, to build your own tags from. */
    resolve,
    /** What to return from Next.js `generateMetadata`. */
    next: (collection: SeoCollection<TOptions>, doc?: object | null, context?: SeoContext) => toNextMetadata(resolve(collection, doc, context)),
    /** What to give Nuxt's `useSeoMeta`. */
    nuxt: (collection: SeoCollection<TOptions>, doc?: object | null, context?: SeoContext) => toNuxtSeoMeta(resolve(collection, doc, context)),
    /** Structured data for the page, as schema.org nodes, to build your own script from. */
    jsonLd: (collection: SeoCollection<TOptions>, doc?: object | null, context?: SeoContext) =>
      buildJsonLd(doc ?? {}, lookup(collection), options, resolve(collection, doc, context), context?.settings),
    /**
     * The text for a `<script type="application/ld+json">` tag. In Next.js:
     * `<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: seo.jsonLdScript("posts", doc) }} />`.
     */
    jsonLdScript: (collection: SeoCollection<TOptions>, doc?: object | null, context?: SeoContext) =>
      jsonLdScript(buildJsonLd(doc ?? {}, lookup(collection), options, resolve(collection, doc, context), context?.settings)),
    /**
     * What to give Nuxt's `useHead`: the canonical and `hreflang` links, and the structured data script. Use it
     * next to `seo.nuxt`, which covers the meta tags.
     */
    nuxtHead: (collection: SeoCollection<TOptions>, doc?: object | null, context?: SeoContext) => {
      const seo = resolve(collection, doc, context);
      return {
        link: toNuxtLinks(seo),
        script: [{ type: "application/ld+json", innerHTML: jsonLdScript(buildJsonLd(doc ?? {}, lookup(collection), options, seo, context?.settings)) }],
      };
    },
    /**
     * Put this in your Next.js root layout's `metadata`, so relative image and canonical addresses resolve
     * against your site: `export const metadata = { ...seo.base, … }`.
     */
    base: { metadataBase: new URL(absoluteUrl(options.siteUrl, "/")) },
    /**
     * The text of `robots.txt`. A site that is not indexable is blocked entirely: because of the `indexable`
     * option, or because editors switched on "block search engines" in the site settings.
     */
    robotsTxt: (settings?: SeoSettings | null): string =>
      buildRobotsTxt(robotsFor(settings), absoluteUrl(options.siteUrl, "/sitemap.xml"), indexable && settings?.blockSearchEngines !== true),
    /** Whether the `indexable` option lets search engines index this site right now. */
    indexable,
  };
}
