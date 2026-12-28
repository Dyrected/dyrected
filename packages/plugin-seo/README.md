# @dyrected/plugin-seo

Search and social metadata for [Dyrected](https://dyrected.com). Adds SEO fields to your collections, a live Google and social card preview in the admin, an optional global settings screen, and sitemap and `robots.txt` helpers.

Works in both self-hosted apps and Dyrected Cloud.

## 1. Install

```bash
pnpm add @dyrected/plugin-seo
```

## 2. Add it to your config

Register `seoPlugin` in `dyrected.config.ts`:

```ts
import { defineConfig } from "@dyrected/core";
import { seoPlugin } from "@dyrected/plugin-seo";

export default defineConfig({
  collections: [],
  globals: [],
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

By default, SEO fields are attached to your collections and include a live search and social share preview inside the editor.

## 3. Register the admin UI

Nuxt apps pick up the admin components automatically. In a Next.js or React app, pass the admin entry where you render `<AdminUI>`:

```tsx
import { AdminUI, mergeAdminComponents } from "@dyrected/admin";
import seoAdmin from "@dyrected/plugin-seo/admin";

export function AdminPage() {
  return (
    <AdminUI
      baseUrl="/dyrected"
      components={mergeAdminComponents(seoAdmin, {})}
    />
  );
}
```

## 4. Use the metadata helpers in your frontend

Bind your shared options once with `createSeo` from `@dyrected/plugin-seo/meta`, then call `seo.next` (Next.js) or `seo.nuxt` / `seo.nuxtHead` (Nuxt) inside your pages. Fetch documents with `depth: 1` so social images include their URL.

```ts
import { createSeo, type SeoOptions } from "@dyrected/plugin-seo/meta";

export const seoOptions = {
  siteUrl: "https://example.com",
  siteName: "Acme Corp",
  collections: {
    pages: { path: "/{slug}", homeSlug: "home" },
    posts: { path: "/blog/{slug}", descriptionField: "excerpt" },
  },
} satisfies SeoOptions;

export const seo = createSeo(seoOptions);
```

In a Next.js App Router page, pass the fetched document into `seo.next`:

```ts
import { loadSeoSettings } from "@dyrected/plugin-seo/meta";
import { seo } from "./seo";
import { server } from "./dyrected-server";

export async function generateMetadata() {
  const { docs } = await server.collection("pages").find({
    where: { slug: { equals: "home" } },
    limit: 1,
    depth: 1,
  });
  return seo.next("pages", docs[0], { settings: await loadSeoSettings(server) });
}
```

`@dyrected/plugin-seo/meta` also exports `buildSitemapXml`, `sitemapEntries`, `buildRobotsTxt`, `buildJsonLd`, `jsonLdScript`, `resolveSeo`, `toNextMetadata`, `toNuxtSeoMeta`, `toNuxtLinks`, and `SETTINGS_SLUG`.

## Options reference

| Option | Required | Default | Description |
| --- | --- | --- | --- |
| `siteUrl` | Yes | none | Public origin used to build canonical URLs and sitemap entries |
| `siteName` | No | none | Default site name added to social share cards and fallback titles |
| `titleTemplate` | No | none | Title pattern using `%s` for the page's own title (for example `"%s | Acme"`) |
| `tab` | No | `"SEO"` | Admin tab the SEO fields are shown on. Give your own fields `admin: { tab: "SEO" }` to sit beside them, or pass `""` to show them with the other fields. |
| `mediaCollection` | No | none | Upload collection (`upload: true`) used for default social images and logos |
| `settings` | No | `false` | Adds the `seo_settings` global so editors can update site-wide defaults in the admin |
| `settingsAccess` | No | none | Access expression controlling who can update the `seo_settings` global |

## Globals added

- `seo_settings`: site-wide defaults (when `settings: true`)

Removing the plugin from `plugins` does not delete saved SEO field values or the `seo_settings` global.

## Develop

```bash
npm run build   # build dist/
npm test        # unit and admin tests
```

## Links

- Documentation: https://docs.dyrected.com/docs/deployment-and-operations/plugins-and-extensions/seo
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
