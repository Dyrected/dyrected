import { hint, isIndexable } from "./env.js";
import type { ResolvedSeo, SeoCollectionOptions, SeoOptions, SeoSettings, SeoValue } from "./types.js";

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
  if (path.startsWith("//")) return `${/^https?:/i.exec(siteUrl)?.[0] ?? "https:"}${path}`;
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
export function pathFor(doc: object, collection: Pick<SeoCollectionOptions, "path" | "homeSlug">): string | undefined {
  if (collection.homeSlug !== undefined && (doc as Doc).slug === collection.homeSlug) return "/";
  return fillPath(collection.path ?? "/{slug}", doc as Doc);
}

/** An address a browser can load: a full URL or a path on the site. Anything else, such as a bare id, is not one. */
const isAddress = (value: string) => /^(https?:)?\/\//i.test(value) || value.startsWith("/");

export function imageUrl(value: unknown): string {
  const found = typeof value === "string" ? value : value && typeof value === "object" && typeof (value as { url?: unknown }).url === "string" ? (value as { url: string }).url : "";
  if (!found) return "";
  if (isAddress(found)) return found;
  hint("image-id", `A social image came back as "${found}", which is not an address. Fetch the document with depth: 1 so the image is populated.`);
  return "";
}

/**
 * Works out the metadata for one document. For each value the first one that exists wins: the editor's fields on
 * the page, then the collection's own fields, then the site settings, then your code options.
 * Pass the document with its image populated (`depth: 1`) so the image has an address.
 *
 * @param settings What editors saved in the `seo_settings` global, if you use it.
 */
export function resolveSeo(
  document: object,
  collection: SeoCollectionOptions,
  site: Pick<SeoOptions, "siteUrl" | "siteName" | "titleTemplate" | "indexable">,
  settings?: SeoSettings | null,
): ResolvedSeo {
  const doc = document as Doc;
  const seo = (doc.seo ?? {}) as SeoValue;
  const siteName = text(settings?.siteName) || site.siteName;
  const titleField = collection.titleField ?? "title";
  const pageTitle = text(seo.metaTitle) || text(doc[titleField]);
  const template = text(settings?.titleTemplate) || site.titleTemplate || (siteName ? `%s | ${siteName}` : "%s");
  const path = pathFor(doc, collection);
  const canonical = text(seo.canonicalUrl);
  const image = imageUrl(seo.image) || (collection.imageField ? imageUrl(doc[collection.imageField]) : "") || imageUrl(settings?.defaultImage);
  const handle = text(settings?.twitterHandle);
  return {
    pageTitle,
    title: pageTitle ? template.replace("%s", pageTitle) : (siteName ?? ""),
    description: text(seo.metaDescription) || (collection.descriptionField ? text(doc[collection.descriptionField]) : "") || text(settings?.defaultDescription),
    url: canonical ? absoluteUrl(site.siteUrl, canonical) : absoluteUrl(site.siteUrl, path ?? "/"),
    image: image ? absoluteUrl(site.siteUrl, image) : undefined,
    siteName,
    noindex: seo.noindex === true || settings?.blockSearchEngines === true || !isIndexable(site.indexable),
    twitterSite: handle ? (handle.startsWith("@") ? handle : `@${handle}`) : undefined,
  };
}

/** Cuts text to a length with an ellipsis, the way a search result does. */
export function truncate(value: string, limit: number): string {
  return value.length <= limit ? value : `${value.slice(0, limit - 1).trimEnd()}…`;
}
