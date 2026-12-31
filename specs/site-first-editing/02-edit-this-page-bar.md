# 02 — "Edit this page" bar

**Status:** In review (2026-12-31). Left: Cloud sandbox check and Safari. · **Phase:** Now · **Depends on:** 01 · **Index:** [README](README.md)

## Outcome

A signed-in editor browsing the site sees a small pill that opens that page in the admin with preview on. Visitors see nothing and load nothing extra.

## How we know someone is an editor

A first-party hint cookie on the site: `dy_edit_hint_<projectId>` (or `dy_edit_hint`). It grants nothing. The pill is a link; the admin asks for sign-in if needed.

So there is **no session check, no API call and no handoff token**. Someone who fakes the cookie sees a link to a sign-in screen.

| Setup | How the cookie is set |
| --- | --- |
| Admin and site on one origin | The admin sets it on sign-in and clears it on sign-out |
| Admin on another origin (Cloud) | **View site** and "Open live site" in the admin add `#dy-edit` to the site URL; the bar sets the cookie and removes the fragment |

- Default lifetime 365 days, renewed on each visit. Cookies cannot exceed about 400 days.
- Safari keeps script-set cookies for only 7 days without a visit. `@dyrected/next` and `@dyrected/nuxt` ship an optional server route that sets the cookie from the server to avoid this. Document the limit for plain React and Vue.
- Cross-origin editors who have never opened the site from the admin don't get the pill. **View site** ([spec 01](01-view-site-and-preview-first.md)) is how they do. Say so in the docs.
- `adminUrl` comes from the site's own config, never from the URL.

## How the bar knows which page it is on

`useLivePreview` has no document ID and server-rendered pages may not call it. So pages declare their target:

```tsx
// Next.js: app/[slug]/page.tsx
<DyrectedEditTarget collection="pages" id={page.id} />
```

```vue
<!-- Nuxt: pages/[slug].vue -->
<DyrectedEditTarget collection="pages" :id="page.id" />
```

`<DyrectedEditTarget global="header" />` adds a secondary menu item. A `useLivePreview` call whose `initialData.id` and `collection` or `global` are set registers itself. A collection document wins over a global. With no target, the bar is hidden unless `fallbackUrl` is set.

Register in an effect with primitive dependencies, and remove on unmount so a route change never shows the previous page's link.

## Component

```tsx
<DyrectedEditBar adminUrl="/admin" />
```

```vue
<DyrectedEditBar admin-url="/admin" />
```

| Prop | Default |
| --- | --- |
| `adminUrl` | `/admin`, `NEXT_PUBLIC_DYRECTED_ADMIN_URL`, or `runtimeConfig.public.dyrected.adminUrl` |
| `projectId` | the framework's existing project ID setting |
| `label` | `Edit this page` |
| `position` | `bottom-right` (or `bottom-left`) |
| `fallbackUrl` | none |

The bar is a compact pill: pencil icon, label, a dismiss button. Dismiss hides it for the tab. "Turn off edit bar" clears the cookie. It is hidden in an iframe and in print, sits below modals, has a visible focus ring and a 44px touch target, and reads well on light and dark sites. Its styles must not leak into or inherit from the site.

Turning it on is `admin.editBar: { enabled, cookieMaxAgeSeconds? }`. `label` and `adminUrl` are component props only: the website makes no request for the config, so a config setting would have done nothing there.

Shared cookie, URL and registry logic lives in `@dyrected/sdk`; framework packages are thin wrappers.

## Tasks

- [ ] Draw the pill and its menu with `ui-consistency:design` (no existing counterpart)
- [x] SDK helpers
- [x] Set and clear the cookie in the admin; `#dy-edit` on **View site** and "Open live site"
- [x] React and Next.js components, server route
- [x] Vue and Nuxt components, auto-registration, Nitro route
- [x] `doctor`: `editBar.enabled` without `siteUrl`, or a cross-origin admin without `adminUrl`
- [x] Docs with Next.js and Nuxt tabs, `hand-off-to-editors.mdx`, skill reference
- [ ] Cloud sandbox check, including a per-request config

## Acceptance

- [x] No cookie: no pill, no request, no layout shift
- [x] Cookie set: pill opens the current document with preview on, after sign-in if needed
- [x] Client-side navigation updates or hides the link
- [x] Hidden inside Live Preview and in print
- [ ] Works same-origin and cross-origin, in Next.js and Nuxt, including Safari

## Screenshots (`screenshots/02/`)

| Name | Must show |
| --- | --- |
| `pill` | Pill over a light page, not covering content or a call to action |
| `pill-dark` | Same over a dark page |
| `pill-menu` | Secondary items, fully on screen on mobile |
| `signed-out` | No pill |

**Skills:** `ui-ux-active` (dismiss and turn off), `ui-ux-passive`. `hallmark` is not needed.
