# 01 — Landing and preview-first editing

**Status:** Not started · **Phase:** Now · **Index:** [README](README.md)

## Outcome

An editor signs in and sees their homepage, not a table. Admins can keep the Dashboard.

## What exists today

- `RootLandingRoute` in `packages/admin/src/index.tsx` redirects only for `admin.homePage`, else shows the Dashboard.
- The global editor already opens with preview on. The document editor starts with it off.
- Both already have a side-by-side preview at 1024px and wider, and a Preview/Edit switch below that.
- The sidebar's Dashboard link points at `/`.
- Sign-in renders at the requested URL, and external sign-in already sends `returnTo`.

## Configuration (`packages/core/src/types/admin.ts`)

```ts
export type AdminLandingTarget =
  | { type: "dashboard" }
  | { type: "customPage"; slug: string }
  | { type: "global"; slug: string; view?: "preview" | "form" }
  | ({ type: "document"; collection: string; view?: "preview" | "form" } & (
      | { id: string; slug?: never }
      | { slug: string; lookupField?: string; id?: never } // lookupField defaults to "slug"
    ));

export interface AdminConfig {
  /** Where editors land after signing in. Takes precedence over homePage. */
  defaultLanding?: AdminLandingTarget;
  /** Per-role overrides, keyed by role name. */
  landingByRole?: Record<string, AdminLandingTarget>;
}
```

Every field is plain JSON. Document each one in TSDoc for the developer who will set it.

## Behavior

1. Pick the target: `landingByRole` (first of the user's roles, in the user's own order, that has an entry), then `defaultLanding`, then `homePage`, then the Dashboard.
2. Wait until the user and schema have loaded before redirecting.
3. A missing, forbidden or deleted target falls back to the Dashboard. No loops, no 404.
4. Add a `/dashboard` route and point the sidebar and role-menu Dashboard items at it. Without this, an editor with a landing target can never open the Dashboard.
5. `view` defaults to `preview` when the target has a `previewUrl`, else `form`.
6. `?view=preview|form` sets the initial state of both editors. Read it in a lazy state initializer or a guarded effect, never during render.
7. In preview view on desktop, the form can be collapsed so the site gets the full width. Clicking a `useDyPath` element opens it again and focuses that field. This collapse control is new: agree its placement with `ui-consistency:design` first.
8. On mobile, `view=preview` starts on the Preview side of the existing switch.
9. An expired session still ends on the requested page after sign-in. Add a test. Change code only if it fails, and then reject absolute and `//` values in any `returnTo`.

## Pattern notes

| Position | Reuse |
| --- | --- |
| Document editor preview control | the `preview` entry in `documentActions` (`edit-page.tsx`), placement `rail` |
| Global editor preview control | the outline `Button` with `aria-pressed` in `editor-page.tsx` |
| Narrow-screen switch | the existing `mobilePreview` state in both editors |
| Breakpoint | `useMediaQuery` at 1024px |
| Preview frame | `LivePreviewPane`; do not add a second frame |

The two editors write the preview control differently. Keep each as it is.

## Tasks

- [ ] `before-` screenshots of landing, document editor and global editor
- [ ] Types and TSDoc
- [ ] Landing resolution and `/dashboard`
- [ ] `?view=` in both editors
- [ ] Collapsible form in preview view
- [ ] Sign-in return test
- [ ] Check the keys reach the admin on Cloud. `onSchemaFetch` already spreads `admin`, so test schema sync before changing `dyrected-pro`
- [ ] `doctor`: every target exists, and has `previewUrl` when `view: "preview"`
- [ ] Docs (`editor-experience/preview.mdx`, configuration overview), skill reference
- [ ] Cloud sandbox check

## Acceptance

- [ ] An `editor` lands on the homepage preview; an `admin` lands on the Dashboard
- [ ] The editor can open the Dashboard from the sidebar and stay there
- [ ] A deleted homepage document shows the Dashboard
- [ ] With no new config, nothing changes

## Screenshots (`screenshots/01/`)

| Name | Must show | Compare with |
| --- | --- | --- |
| `landing-preview` | Homepage preview fills most of the screen; clear way to edit fields | [try-desktop](references/tova/try-desktop.png), [try-mobile](references/tova/try-mobile.png) |
| `form-open` | Clicked field focused, preview still visible on desktop | [sidebar](references/tova/sidebar-desktop.png) |
| `mobile-edit` | Edit side, nothing clipped | [content-mobile](references/tova/content-mobile.png) |
| `dashboard` | `/dashboard` with the sidebar item active | `before-` |

**Skills:** `ui-ux-form` (field focus), `ui-ux-passive` (loading and fallback).
