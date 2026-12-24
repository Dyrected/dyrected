# @dyrected/plugin-seo

Search and social metadata for [Dyrected](https://dyrected.com): adds SEO fields to your collections, a live Google and social card preview in the admin, an optional global settings screen, and sitemap / `robots.txt` helpers.

Works in both self-hosted apps and **Dyrected Cloud**.

## 1. Install

```bash
npm install @dyrected/plugin-seo
```

## 2. Add it to your config

```ts
// dyrected.config.ts
import { defineConfig } from "@dyrected/core";
import { seoPlugin } from "@dyrected/plugin-seo";

export default defineConfig({
  // ...
  plugins: [
    seoPlugin({
      siteUrl: "https://example.com",
      siteName: "Acme Corp",
      titleTemplate: "%s | Acme Corp",
      mediaCollection: "media",
      settings: true,
    }),
  ],
});
```

By default, SEO fields are attached to your collections and include a live search & social share preview inside the editor.

## 3. Register the admin UI

Nuxt apps pick up the admin components automatically. In a **Next.js / React** app, pass the admin entry where you render `<AdminUI>`:

```tsx
import { AdminUI, mergeAdminComponents } from "@dyrected/admin";
import seoAdmin from "@dyrected/plugin-seo/admin";

<AdminUI components={mergeAdminComponents(seoAdmin, myComponents)} />
```

## 4. Use the metadata helpers in your frontend

Import the framework-agnostic helpers from `@dyrected/plugin-seo/meta` to generate page metadata, Open Graph tags, JSON-LD, sitemaps, and `robots.txt` entries.

```ts
import { SETTINGS_SLUG } from "@dyrected/plugin-seo/meta";
```

*(See your package's generated types in `@dyrected/plugin-seo/meta` for the full list of exported metadata, sitemap, and robots helpers.)*

## Options reference

| Option | Required | Default | Description |
|---|---|---|---|
| `siteUrl` | Yes | — | Public origin used to build canonical URLs and sitemap entries. |
| `siteName` | No | — | Default site name added to social share cards and fallback titles. |
| `titleTemplate` | No | — | Title pattern using `%s` for the page's own title (e.g. `"%s | Acme"`). |
| `tab` | No | `"SEO"` | Admin tab the SEO fields are shown on. Give your own fields `admin: { tab: "SEO" }` to sit beside them. `""` shows them with the other fields. |
| `mediaCollection` | No | — | Upload collection (`upload: true`) used for default social images and logos. |
| `settings` | No | `false` | Adds the `seo_settings` global so editors can update site-wide defaults in the admin. |
| `settingsAccess` | No | — | Access expression controlling who can update the `seo_settings` global. |

## Globals added

- `seo_settings` — site-wide defaults *(when `settings: true`)*

> Removing the plugin from `plugins` does **not** delete saved SEO field values or the `seo_settings` global.

## Develop

```bash
npm run build   # build dist/
npm test        # unit and admin tests
```

## License

BSL-1.1
