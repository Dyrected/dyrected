# @dyrected/plugin-seo

## 5.0.1

### Patch Changes

- e59406a: `dyrected doctor` now reports missing plugin secrets (here and on Cloud), email rules that have nothing to send them, menu entries that are missing, a Cloud deployment that is behind your config, and suggestions about your content model. Each problem comes with the command or setting that fixes it. `doctor --json` prints the results for scripts and coding agents, and `dyrected deploy --check` exits with an error when Cloud is not running your config.

  `doctor` no longer calls valid plugin options such as `forms` and `notify` unknown.

## 5.0.0

### Minor Changes

- 64b9786: An empty image field can show the image your site falls back to, with `admin.placeholder: "{{ site_settings.defaultImage }}"`. The SEO plugin uses it, so an empty "Social image" shows your default.

### Patch Changes

- Updated dependencies [5b5c5d2]
- Updated dependencies [74a355d]
- Updated dependencies [4435c83]
- Updated dependencies [57bbd05]
- Updated dependencies [54883aa]
- Updated dependencies [610d155]
- Updated dependencies [0648ad9]
- Updated dependencies [64b9786]
- Updated dependencies [5440a07]
- Updated dependencies [1825920]
  - @dyrected/core@2.37.0
  - @dyrected/react@2.37.0

## 4.1.0

### Minor Changes

- e0d50d4: The SEO fields now sit on their own "SEO" tab in the editor. Put your own fields beside them with `admin: { tab: "SEO" }`, rename the tab with `seoPlugin({ tab: "Search" })`, or set `tab: ""` to keep the fields with the rest of the form.

### Patch Changes

- Updated dependencies [1f32bdc]
  - @dyrected/core@2.36.1
  - @dyrected/react@2.36.1

## 4.0.0

### Patch Changes

- Updated dependencies [b552cfb]
  - @dyrected/core@2.36.0
  - @dyrected/react@2.36.0

## 3.0.0

### Patch Changes

- Updated dependencies [17f58ba]
- Updated dependencies [fc737b4]
  - @dyrected/core@2.35.0
  - @dyrected/react@2.35.0

## 2.0.1

### Patch Changes

- 0a2093d: Read `process.env.VERCEL_ENV` and `process.env.NODE_ENV` with literal keys in `isProduction()` instead of dynamic `process.env?.[name]` indexing so `dyrected deploy` compatibility checks pass on Dyrected Cloud.

## 2.0.0

### Minor Changes

- f6b208f: Add explicit `ui`, `collectionFilter`, `description`, and `placeholder` metadata hints to `PluginOptionField`, and update `@dyrected/plugin-notifications`, `@dyrected/plugin-seo`, and `@dyrected/plugin-form-builder` `optionsSchema` definitions with explicit UI hints, descriptions, placeholders, and defaults.

### Patch Changes

- Updated dependencies [f6b208f]
  - @dyrected/core@2.34.0
  - @dyrected/react@2.34.0

## 1.0.0

### Patch Changes

- Updated dependencies [65919b0]
  - @dyrected/core@2.33.0
  - @dyrected/react@2.33.0

## 0.2.0

### Minor Changes

- c844819: Add site-wide SEO settings, structured data and alternate languages to the SEO plugin. Editors get an "SEO settings" global for the site name, title template, default description and share image, X account, a "block search engines" switch, robots rules and organisation details, and `loadSeoSettings` passes them to the `createSeo` helpers. `seo.jsonLd`, `seo.jsonLdScript` and `seo.nuxtHead` write JSON-LD for the organisation, website, pages, articles and breadcrumbs. `i18n` links the language versions of a page with `hreflang` in the page, in `findTranslations` and in the sitemap, and adds language and translation key fields. `loadSeoSettings`, `findTranslations` and `sitemapEntries` are now also exported from the browser-safe `/meta` entry.
- 5753b35: Add `@dyrected/plugin-seo`: SEO and social fields for your collections, a live Google and social preview in the editor, `resolveSeo` with Next.js and Nuxt metadata adapters, and sitemap and robots.txt helpers.

### Patch Changes

- bb0e3ff: Make the SEO plugin safer and shorter to use. `createSeo(options)` binds your settings once, so a page is `seo.next("pages", doc)` or `seo.nuxt("pages", doc)`. Sites that are not in production are marked noindex and blocked in robots.txt by default (the `indexable` option). Next.js titles no longer get a layout template applied twice, a social image that is only an id is ignored with a hint instead of becoming a made-up address, protocol-relative image addresses resolve, the sitemap says why a collection is missing, and `buildRobotsTxt` supports allow rules, crawler groups and `blockAiCrawlers`.
