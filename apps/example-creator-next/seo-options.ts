import type { SeoOptions } from "@dyrected/plugin-seo/meta";

/** Read by the CMS config and by the pages that build metadata, so the site address and paths cannot drift apart. */
export const seoOptions = {
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3007",
  siteName: "Future You Coaching",
  robots: { disallow: ["/admin", "/dyrected"] },
  collections: {
    pages: { path: "/{slug}", homeSlug: "home" },
  },
} satisfies SeoOptions;
