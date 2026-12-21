---
"@dyrected/plugin-seo": patch
---

Make the SEO plugin safer and shorter to use. `createSeo(options)` binds your settings once, so a page is `seo.next("pages", doc)` or `seo.nuxt("pages", doc)`. Sites that are not in production are marked noindex and blocked in robots.txt by default (the `indexable` option). Next.js titles no longer get a layout template applied twice, a social image that is only an id is ignored with a hint instead of becoming a made-up address, protocol-relative image addresses resolve, the sitemap says why a collection is missing, and `buildRobotsTxt` supports allow rules, crawler groups and `blockAiCrawlers`.
