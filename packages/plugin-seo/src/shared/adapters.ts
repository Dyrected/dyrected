import type { ResolvedSeo } from "./types.js";

/**
 * The shape Next.js expects from `generateMetadata`. Return it from there, with the document you fetched:
 * `return toNextMetadata(resolveSeo(doc, settings, site))`.
 */
export function toNextMetadata(seo: ResolvedSeo) {
  return {
    // `absolute` because the title is already written with the site's template. Without it, a `title.template`
    // in your layout would be applied a second time.
    title: { absolute: seo.title },
    description: seo.description || undefined,
    alternates: { canonical: seo.url },
    robots: seo.noindex ? { index: false, follow: false } : undefined,
    openGraph: {
      title: seo.title,
      description: seo.description || undefined,
      url: seo.url,
      siteName: seo.siteName,
      images: seo.image ? [seo.image] : undefined,
      type: "website" as const,
    },
    twitter: {
      card: seo.image ? ("summary_large_image" as const) : ("summary" as const),
      site: seo.twitterSite,
      title: seo.title,
      description: seo.description || undefined,
      images: seo.image ? [seo.image] : undefined,
    },
  };
}

/** The object to give Nuxt's `useSeoMeta()`. */
export function toNuxtSeoMeta(seo: ResolvedSeo) {
  return {
    title: seo.title,
    description: seo.description || undefined,
    robots: seo.noindex ? "noindex, nofollow" : undefined,
    ogTitle: seo.title,
    ogDescription: seo.description || undefined,
    ogUrl: seo.url,
    ogSiteName: seo.siteName,
    ogImage: seo.image,
    twitterCard: seo.image ? ("summary_large_image" as const) : ("summary" as const),
    twitterSite: seo.twitterSite,
    twitterTitle: seo.title,
    twitterDescription: seo.description || undefined,
    twitterImage: seo.image,
  };
}
