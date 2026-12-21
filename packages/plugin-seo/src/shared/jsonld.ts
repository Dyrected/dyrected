import { absoluteUrl, imageUrl, pathFor } from "./resolve.js";
import type { ResolvedSeo, SeoCollectionOptions, SeoOptions, SeoSettings } from "./types.js";

type Doc = Record<string, unknown>;
/** One piece of structured data, as the schema.org vocabulary describes it. */
export type JsonLdNode = Record<string, unknown>;

const compact = (node: JsonLdNode): JsonLdNode => Object.fromEntries(Object.entries(node).filter(([, value]) => value !== undefined && value !== "" && !(Array.isArray(value) && value.length === 0)));

/** A name in a field: text, or a related document with a `name` or `title`. */
function nameOf(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined;
  if (value && typeof value === "object") {
    const found = (value as Doc).name ?? (value as Doc).title;
    return typeof found === "string" ? found.trim() || undefined : undefined;
  }
  return undefined;
}

const isoDate = (value: unknown): string | undefined => {
  if (typeof value !== "string" && !(value instanceof Date)) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

const titleCase = (segment: string) => decodeURIComponent(segment).replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

/** The organisation and website that every page's data can point to. */
function siteNodes(site: Pick<SeoOptions, "siteUrl" | "siteName">, settings: SeoSettings | null | undefined) {
  const name = settings?.organization?.name?.trim() || settings?.siteName?.trim() || site.siteName;
  const logo = imageUrl(settings?.organization?.logo);
  const organization = name
    ? compact({
        "@type": "Organization",
        "@id": `${absoluteUrl(site.siteUrl, "/")}#organization`,
        name,
        url: absoluteUrl(site.siteUrl, "/"),
        logo: logo ? absoluteUrl(site.siteUrl, logo) : undefined,
        sameAs: (settings?.organization?.sameAs ?? []).map((row) => row.url).filter((url): url is string => Boolean(url)),
      })
    : undefined;
  const website = compact({
    "@type": "WebSite",
    "@id": `${absoluteUrl(site.siteUrl, "/")}#website`,
    url: absoluteUrl(site.siteUrl, "/"),
    name: settings?.siteName?.trim() || site.siteName,
    publisher: organization ? { "@id": organization["@id"] } : undefined,
  });
  return { organization, website };
}

/**
 * Structured data for one page, as a list of schema.org nodes: the page itself, a breadcrumb trail, and on the
 * home page the organisation and website. Search engines use it for rich results.
 */
export function buildJsonLd(
  document: object,
  collection: SeoCollectionOptions,
  site: Pick<SeoOptions, "siteUrl" | "siteName" | "i18n">,
  seo: ResolvedSeo,
  settings?: SeoSettings | null,
): JsonLdNode[] {
  const doc = document as Doc;
  const { organization, website } = siteNodes(site, settings);
  const path = pathFor(doc, collection, site.i18n) ?? "/";
  const isHome = path === "/";
  const type = collection.schema ?? "WebPage";
  const nodes: JsonLdNode[] = [];
  if (isHome) nodes.push(...[organization, website].filter((node): node is JsonLdNode => node !== undefined));

  const written = type !== "WebPage";
  nodes.push(
    compact({
      "@type": type,
      "@id": `${seo.url}#${written ? "article" : "webpage"}`,
      url: seo.url,
      ...(written ? { headline: seo.pageTitle } : { name: seo.pageTitle }),
      inLanguage: seo.locale,
      description: seo.description,
      image: seo.image ? [seo.image] : undefined,
      datePublished: written ? isoDate(doc[collection.publishedField ?? "createdAt"]) : undefined,
      dateModified: written ? isoDate(doc[collection.modifiedField ?? "updatedAt"]) : undefined,
      author: written && nameOf(doc[collection.authorField ?? ""]) ? { "@type": "Person", name: nameOf(doc[collection.authorField ?? ""]) } : undefined,
      publisher: written && organization ? { "@id": organization["@id"] } : undefined,
      mainEntityOfPage: written ? { "@type": "WebPage", "@id": seo.url } : undefined,
      isPartOf: !written ? { "@id": website["@id"] } : undefined,
    }),
  );

  if (collection.breadcrumbs !== false && !isHome) {
    const segments = path.split("/").filter(Boolean);
    const items = [
      { name: "Home", url: absoluteUrl(site.siteUrl, "/") },
      ...segments.map((segment, index) => ({
        name: index === segments.length - 1 ? seo.pageTitle || titleCase(segment) : titleCase(segment),
        url: index === segments.length - 1 ? seo.url : absoluteUrl(site.siteUrl, `/${segments.slice(0, index + 1).join("/")}`),
      })),
    ];
    nodes.push({
      "@type": "BreadcrumbList",
      itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: item.url })),
    });
  }
  return nodes;
}

/**
 * The text to put inside `<script type="application/ld+json">`. It escapes `<`, so a title can never close the
 * script tag early.
 */
export function jsonLdScript(nodes: JsonLdNode[]): string {
  return JSON.stringify({ "@context": "https://schema.org", "@graph": nodes }).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
