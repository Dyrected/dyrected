import type { SeoOptions } from "@dyrected/plugin-seo/meta";

/** Read by the CMS config and by the pages that build metadata, so the site address and paths cannot drift apart. */
export const seoOptions = {
  siteUrl: process.env.NUXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  siteName: "SnackTrack Pro",
  robots: { disallow: ["/admin"] },
  collections: {
    pages: { path: "/{slug}", homeSlug: "home" },
    blog: { path: "/blog/{slug}", schema: "BlogPosting" },
  },
} satisfies SeoOptions;
