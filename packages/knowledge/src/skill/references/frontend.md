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
| Media (image, video, audio, file) | `<DyrectedMedia>` | `<DyrectedMedia>` | `DyrectedMedia` |
| Blocks | `<Blocks items={page.layout} path="layout" components={…} />` | `<DyrectedBlocks>` | `Blocks` |
| URL | `<DyrectedLink value={page.cta} />` | `<DyrectedLink>` | `DyrectedLink` |
| Icon | `<DyrectedIcon name={item.icon} fallback="Circle" />` | `<DyrectedIcon>` | `DyrectedIcon` |

Relationships and uploads are populated one level deep by default. `Blocks` skips a `blockType` it has no component for and warns about it while developing, so check every block you defined has one.

## Preview and click-to-edit

Give every routed collection `admin.previewUrl` and `admin.previewMode: "postMessage"` (or `"token"` when the route fetches unpublished drafts on the server). Write `previewUrl` as a string expression returning a relative path, which also works on Cloud:

```ts
admin: {
  previewUrl: "slug == 'home' ? '/' : '/' + slug",
  previewMode: "postMessage",
}
```

If the live route only shows published documents, send drafts to a preview route. On a collection with `drafts` or a `workflow`, `_workflow.publishedRevision` has a value only while something is published:

```ts
previewUrl: "_workflow.publishedRevision ? '/' + slug : '/preview'",
```

The preview route renders whatever `useLivePreview` receives. Using `_workflow` on a collection without `drafts` or a `workflow` is a config error.

Skip `previewUrl` on collections without their own route: uploads (`media`), sidebar-only items (`promotions`), and non-visual globals (feature flags, redirect tables, SEO defaults).

For **visual globals** (header, footer, site navigation, announcement banners, branding), set `admin.previewUrl` to a relative path such as `"/"` (`previewMode` defaults to `"postMessage"`, the only mode supported for globals). Scope both hooks to the global's slug so edits and clicks never collide with the page rendered underneath:

```tsx
const { data } = useLivePreview({ initialData, global: "site-navigation" });
const dy = useDyPath({ global: "site-navigation" });
```

You can also wrap a subtree in `<DyPathProvider global="site-navigation" path="footerSections">`. Existing collection pages keep working without adding a scope.

**Every collection with `previewUrl` needs click-to-edit—not just block-based `pages`.** Detail collections such as `blog-posts`, products, or case studies must annotate:

- Every visible **top-level field** (`title`, `excerpt`, `summary`, `category`, `date`, `readTime`, `image`, `body`).
- **Nested object fields** with dotted paths (`author.initials`, `author.name`, `author.role`).
- **Block sub-fields**, including captions (`content.<index>.caption`) alongside `Blocks` (which sets paths automatically when used).

Pass the route's `searchParams` into the server data loader so `getPreviewToken(searchParams)` / `client.getPreviewData(token)` loads unpublished drafts in preview:

```tsx
// Next.js App Router server page
export default async function PostPage({ params, searchParams }) {
  const { slug } = await params;
  const post = await getPostBySlug(slug, await searchParams);
  return <PostClient post={post} />;
}
```

Then pass that data to a client component:

```tsx
"use client";
import { useLivePreview, useDyPath } from "@dyrected/react";

export function PostClient({ post: initialPost }) {
  const { data: post } = useLivePreview({ initialData: initialPost });
  const dy = useDyPath();
  return (
    <article>
      <h1 {...dy("title")}>{post.title}</h1>
      <p {...dy("author.name")}>{post.author?.name}</p>
    </article>
  );
}
```

Import these from `@dyrected/react` in Next.js client components, not from a server entry. `Blocks` sets the path for each block, so never write an index by hand when using it. The same annotations let the admin's **Compare to live** outline changes and scroll the live and draft pages together; `useLivePreview` handles it. In Nuxt, `useLivePreview` and `useDyPath` are auto-imported.

To test: for **each** collection with `previewUrl`, open an entry in the admin, type in both a top-level field and a block field, and confirm the preview updates; then click each in the preview and confirm the matching field gets focus. While editing, an upload in the live data can be an ID instead of the file object, so resolve it via your media endpoint or keep the server's image when it is. On Dyrected Cloud, add the frontend origin (and any redirect target, such as both apex and `www`) under **Build → API Keys → Allowed origins (CORS)** so the project admin's CSP `frame-src` allows the preview iframe.

## Getting editors in and out

Offer this once preview works.

- `admin.siteUrl` adds **View site** to the admin sidebar.
- `admin.editBar: { enabled: true }` plus `<DyrectedEditBar />` in the root layout shows signed-in editors an "Edit this page" button. Next.js: `@dyrected/next/edit-bar`. Nuxt: auto-registered. React: `@dyrected/react/edit-bar`. Vue: `@dyrected/vue`. It grants no access and adds nothing for visitors.
- Each page declares its document: `<DyrectedEditTarget collection="pages" id={page.id} />` (Nuxt: `:id="page.id"`), or `global="header"`. A `useLivePreview` call with `collection` or `global` and an `id` already does this.
- Admin on another origin (Cloud): set `NEXT_PUBLIC_DYRECTED_ADMIN_URL` or `NUXT_PUBLIC_DYRECTED_ADMIN_URL`. The editor gets the button after opening the site from **View site** once.
- `admin.askDeveloper: { whatsapp: "+234..." }` or `{ email: "..." }` adds "Ask my developer" to documents and globals. Ask for the number or address; never invent one.

Check with `npx dyrected doctor`.

## Embedding and demos

The admin fills its parent, so wrap it in an element with a height (`100dvh` for a full page). For a public demo, never expose the real admin or content: make a second config with `sqliteAdapter({ filename: ":memory:" })`, no auth collection, `exposeSchemaPublicly: true`, open `access` on made-up content and no uploads or email, mount it under its own `basePath`, and pass that as the demo admin's `baseUrl`.

## Publishing from the admin

Collections with `drafts: true` or a `workflow` need no extra setup to publish from the admin. The collection table shows a **Status** column, and editors can change status from the badge, the row's menu, the entry's View page or the editor. They only see transitions their role may run.

## Custom field components

Register with `components.fields` and point a field at it with `admin.component`. Props: `value`, `onChange`, `doc`, `field`, `path`, `disabled`, `collection`, `context`.

- `doc` is the whole record, also for nested fields, with `id` once saved. Never read the ID from the URL.
- `useDocument<T>()` returns `{ doc, id }`; `useField<T>()` returns `value` and `setValue`. Both are in `@dyrected/react` and `@dyrected/vue` (refs in Vue). `useDocument()` also works in custom forms, action dialogs and detail views.
- `defineFieldComponent<TValue, TDoc>()` and `FieldComponentProps<TValue, TDoc>` add types.
- `row`, `record` and `data` are deprecated aliases of `doc`. For neighbouring values in a nested field, use `context.siblingData`.
