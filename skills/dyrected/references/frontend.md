# Connecting the frontend

Dyrected must be where the page gets its content. Remove the old constants once the page reads from Dyrected, and keep fallbacks from hiding a broken connection.

## Reading

```ts
import { createClient } from "@dyrected/sdk";

const client = createClient({ baseUrl, projectId, apiKey }); // projectId and apiKey are for Cloud
const settings = await client.global("settings").get();
const { docs } = await client.collection("pages").find({ where: { slug: { equals: slug } }, limit: 1 });
```

There is no `findBySlug`. A missing page should return the framework's 404.

Common filter operators: `equals`, `not_equals`, `in`, `not_in`, `gt`, `gte`, `lt`, `lte`, `contains`, `not_contains` (case-insensitive, keeps empty or null fields), `starts_with`, and `exists`. On `multiSelect` and `hasMany` relationship fields, `in` and `not_in` check whole items in the list (so `new` will not match `renewal`). On `url` fields stored as objects, text filters match the link URL.

Cloud variable names: `NEXT_PUBLIC_DYRECTED_URL`, `NEXT_PUBLIC_DYRECTED_PROJECT_ID`, `NEXT_PUBLIC_DYRECTED_API_KEY` in Next.js; `NUXT_PUBLIC_…` in Nuxt; `VITE_…` with Vite. The secret key never gets a public prefix.

## Rendering

| Field | React and Next.js (`@dyrected/react`) | Nuxt (auto-imported) | Vue (`@dyrected/vue`) |
| --- | --- | --- | --- |
| Rich text | `<DyrectedRichText content={body} />` | `<DyrectedRichText>` | `DyrectedRichText` |
| Image | `<DyrectedImage>` or `image.url` | `<DyrectedImage>` | `DyrectedImage` |
| Blocks | `<Blocks items={page.layout} path="layout" components={…} />` | `<DyrectedBlocks>` | `Blocks` |
| URL | `<DyrectedLink value={page.cta} />` | `<DyrectedLink>` | `DyrectedLink` |

Relationships and uploads are populated one level deep by default. `Blocks` skips a `blockType` it has no component for and warns about it while developing, so check every block you defined has one.

## Preview and click-to-edit

Give each routed collection `admin.previewUrl`. Write it as a string expression returning a relative path, which also works on Cloud:

```ts
admin: { previewUrl: "slug == 'home' ? '/' : '/' + slug" }
```

Render published content on the server, then pass it to a client component:

```tsx
"use client";
import { useLivePreview, useDyPath } from "@dyrected/react";

export function Hero({ page }) {
  const { data } = useLivePreview({ initialData: page });
  const dy = useDyPath();
  return <h1 {...dy("heading")}>{data.heading}</h1>;
}
```

Import these from `@dyrected/react` in Next.js client components, not from a server entry. `Blocks` sets the path for each block, so never write an index by hand. The same annotations let the admin's **Compare to live** outline changes and scroll the live and draft pages together; `useLivePreview` handles it. In Nuxt, `useLivePreview` and `useDyPath` are auto-imported.

To test: open a page in the admin, type in a field, and check the preview changes; then click the text in the preview and check the field gets focus. While editing, an upload in the live data can be an ID instead of the file, so keep the server's image when it is. On Dyrected Cloud, add the frontend origin (and any redirect target, such as both apex and `www`) under **Build → API Keys → Allowed origins (CORS)** so the project admin's CSP `frame-src` allows the preview iframe.

## Embedding and demos

The admin fills its parent, so wrap it in an element with a height (`100dvh` for a full page). For a public demo, never expose the real admin or content: make a second config with `sqliteAdapter({ filename: ":memory:" })`, no auth collection, `exposeSchemaPublicly: true`, open `access` on made-up content and no uploads or email, mount it under its own `basePath`, and pass that as the demo admin's `baseUrl`.
