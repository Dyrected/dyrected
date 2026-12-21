import type { ResolvedSeo, SeoCollectionOptions, SeoOptions, SeoValue } from "./types.js";

type Doc = Record<string, unknown>;

/** Titles longer than this are cut off in Google's results. */
export const TITLE_LIMIT = 60;
/** Descriptions longer than this are cut off in Google's results. */
export const DESCRIPTION_LIMIT = 155;

/** The per-collection settings with defaults filled in. */
export function collectionSettings(options: Pick<SeoOptions, "collections">): Record<string, Required<Pick<SeoCollectionOptions, "path" | "titleField">> & SeoCollectionOptions> {
  const entries = Array.isArray(options.collections) ? options.collections.map((slug) => [slug, {}] as const) : Object.entries(options.collections);
  return Object.fromEntries(entries.map(([slug, value]) => [slug, { path: "/{slug}", titleField: "title", ...value }]));
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Joins a site address and a path with exactly one slash between them. */
export function absoluteUrl(siteUrl: string, path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

/** Fills `{slug}`-style placeholders from the document. A placeholder with no value is left out of the result. */
export function fillPath(path: string, doc: Doc): string | undefined {
  let missing = false;
  const filled = path.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = doc[key];
    if (typeof value === "string" || typeof value === "number") return encodeURIComponent(String(value));
    missing = true;
    return "";
  });
  return missing ? undefined : filled;
}

/** The path a document is served at, or `undefined` when a placeholder in `path` has no value. */
export function pathFor(doc: Doc, collection: Pick<SeoCollectionOptions, "path" | "homeSlug">): string | undefined {
  if (collection.homeSlug !== undefined && doc.slug === collection.homeSlug) return "/";
  return fillPath(collection.path ?? "/{slug}", doc);
}

function imageUrl(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof (value as { url?: unknown }).url === "string") return (value as { url: string }).url;
  return "";
}

/**
 * Works out the metadata for one document: the editor's SEO fields first, then the document's own fields.
 * Pass the document with its image populated (`depth: 1`) so the image has an address.
 */
export function resolveSeo(doc: Doc, collection: SeoCollectionOptions, site: Pick<SeoOptions, "siteUrl" | "siteName" | "titleTemplate">): ResolvedSeo {
  const seo = (doc.seo ?? {}) as SeoValue;
  const titleField = collection.titleField ?? "title";
  const pageTitle = text(seo.metaTitle) || text(doc[titleField]);
  const template = site.titleTemplate ?? (site.siteName ? `%s | ${site.siteName}` : "%s");
  const path = pathFor(doc, collection);
  const canonical = text(seo.canonicalUrl);
  const image = imageUrl(seo.image) || (collection.imageField ? imageUrl(doc[collection.imageField]) : "");
  return {
    pageTitle,
    title: pageTitle ? template.replace("%s", pageTitle) : (site.siteName ?? ""),
    description: text(seo.metaDescription) || (collection.descriptionField ? text(doc[collection.descriptionField]) : ""),
    url: canonical ? absoluteUrl(site.siteUrl, canonical) : absoluteUrl(site.siteUrl, path ?? "/"),
    image: image ? absoluteUrl(site.siteUrl, image) : undefined,
    siteName: site.siteName,
    noindex: seo.noindex === true,
  };
}

/** Cuts text to a length with an ellipsis, the way a search result does. */
export function truncate(value: string, limit: number): string {
  return value.length <= limit ? value : `${value.slice(0, limit - 1).trimEnd()}…`;
}
