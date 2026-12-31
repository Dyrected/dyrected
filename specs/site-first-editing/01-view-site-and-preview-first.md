# 01 — View site and preview-first editing

**Status:** Not started · **Phase:** Now · **Index:** [README](README.md)

## Outcome

An editor gets from the admin to their website in one click, and from a page to its editor with the preview already showing.

Signing in still lands on the Dashboard. Nothing redirects, and Pages works as it does today.

## The flow

1. Sign in and land on the Dashboard.
2. Click **View site**.
3. Browse to a page and click **Edit this page** ([spec 02](02-edit-this-page-bar.md)).
4. The page opens in the admin with its preview showing.

## What exists today

- The sidebar and Dashboard have no link to the website.
- The admin already receives `admin.siteUrl`.
- The global editor already opens with preview on. The document editor starts with it off.
- Both already have a side-by-side preview at 1024px and wider, and a Preview/Edit switch below that.
- Sign-in renders at the requested URL, and external sign-in already sends `returnTo`.

## Behavior

1. **View site** sits in the sidebar, opens `siteUrl` in a new tab, and is hidden when `siteUrl` is not set. No new setting.
2. When `admin.editBar.enabled` is true, the link adds `#dy-edit` so the pill turns on ([spec 02](02-edit-this-page-bar.md)).
3. `?view=preview|form` sets the initial state of both editors. Read it in a lazy state initializer or a guarded effect, never during render. Without it, the editors behave as they do today.
4. On mobile, `view=preview` starts on the Preview side of the existing switch.
5. An expired session still ends on the requested page after sign-in. Add a test. Change code only if it fails, and then reject absolute and `//` values in any `returnTo`.

## Pattern notes

| Position | Reuse |
| --- | --- |
| View site link | the sidebar item in `components/layout/admin-shell.tsx` |
| Document editor preview control | the `preview` entry in `documentActions` (`edit-page.tsx`), placement `rail` |
| Global editor preview control | the outline `Button` with `aria-pressed` in `editor-page.tsx` |
| Narrow-screen switch | the existing `mobilePreview` state in both editors |
| Breakpoint | `useMediaQuery` at 1024px |
| Preview frame | `LivePreviewPane`; do not add a second frame |

The two editors write the preview control differently. Keep each as it is.

The sidebar can be built from a custom `navigation` or a role menu. Check that **View site** appears in each, and on Cloud, where the admin is embedded and hides its own mobile bar.

## Tasks

- [ ] `before-` screenshots of the sidebar, document editor and global editor
- [ ] **View site** link
- [ ] `?view=` in both editors
- [ ] Sign-in return test
- [ ] `doctor`: a collection or global has `previewUrl` but `siteUrl` is not set
- [ ] Docs (`editor-experience/preview.mdx`), skill reference
- [ ] Cloud sandbox check, including a per-request config

## Acceptance

- [ ] Sign-in lands on the Dashboard, as before
- [ ] **View site** opens the website, and is absent without `siteUrl`
- [ ] A link with `?view=preview` opens a document with the preview showing
- [ ] Opening a page from Pages behaves as before

## Screenshots (`screenshots/01/`)

| Name | Must show | Compare with |
| --- | --- | --- |
| `view-site` | The link in the sidebar, and in the mobile menu | `before-` |
| `preview-first` | Preview showing beside the form on desktop, and first on mobile | [try-desktop](references/tova/try-desktop.png), [try-mobile](references/tova/try-mobile.png) |
| `click-to-edit` | Clicking a headline in the preview focuses its field | [sidebar](references/tova/sidebar-desktop.png) |
| `mobile-edit` | Edit side, nothing clipped | [content-mobile](references/tova/content-mobile.png) |

**Skills:** `ui-ux-form` (field focus), `ui-ux-passive` (loading).
