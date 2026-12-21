---
"@dyrected/plugin-seo": minor
---

Add site-wide SEO settings, structured data and alternate languages to the SEO plugin. Editors get an "SEO settings" global for the site name, title template, default description and share image, X account, a "block search engines" switch, robots rules and organisation details, and `loadSeoSettings` passes them to the `createSeo` helpers. `seo.jsonLd`, `seo.jsonLdScript` and `seo.nuxtHead` write JSON-LD for the organisation, website, pages, articles and breadcrumbs. `i18n` links the language versions of a page with `hreflang` in the page, in `findTranslations` and in the sitemap, and adds language and translation key fields. `loadSeoSettings`, `findTranslations` and `sitemapEntries` are now also exported from the browser-safe `/meta` entry.
