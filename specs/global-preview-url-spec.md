# Global `previewUrl` & Scoped Live Preview Specification

**Status:** Implemented (core, sdk, react, vue, nuxt, admin, cli `doctor`, docs, skill; `apps/www` dogfooding pending npm minor publish)  
**Date:** 2026-12-29  
**Packages affected:** `@dyrected/core`, `@dyrected/sdk`, `@dyrected/react`, `@dyrected/vue`, `@dyrected/nuxt`, `@dyrected/admin`, `@dyrected/knowledge`, `dyrected` (CLI `doctor`)

## 1. Goal

Let visual globals—such as headers, footers, site navigation, announcement banners, branding/theme settings, and store info—declare `admin.previewUrl` and render inside the Admin UI's `LivePreviewPane` with real-time updates and click-to-edit.

Today:
- `GlobalConfig.admin` in `packages/core/src/types/schema-config.ts` has no `previewUrl` or `previewMode`.
- `LivePreviewPane` is only mounted in `packages/admin/src/pages/collections/edit-page.tsx`, not in `packages/admin/src/pages/globals/editor-page.tsx`.
- `useLivePreview` and `useDyPath` assume a **single document per previewed page**:
  - `dyrected-live-preview` messages carry `{ type, data }` with no target `scope` or `slug`.
  - `dyrected-element-clicked` messages carry `{ type, path }` with no target `scope` or `slug`.
  - Multiple `useLivePreview` instances on one page (e.g. a page + `Navbar` + `Footer`) would overwrite each other's state and double-fire click-to-edit events.

### Non-goals
- Adding server-side preview tokens (`mode: "token"`) for globals in v1. Globals default to `"postMessage"` (SSR draft token storage can be added later if needed).
- Showing globals inside the URL field's internal link picker (`packages/admin/src/components/forms/fields/url-field.tsx` continues listing collections only).
- Adding `previewUrl` to non-visual globals (feature flags, redirect tables, SEO defaults, integration keys).

---

## 2. Config Contract (`@dyrected/core`)

Extend `GlobalConfig.admin` in `packages/core/src/types/schema-config.ts`:

```ts
admin?: {
  // ...existing properties (icon, group, description, hidden, etc.)

  /**
   * Relative path (or expression) on the frontend where this global is visible,
   * e.g. `"/"` for header/footer navigation or `"/contact"` for store hours.
   * Keep it a plain relative path string for Dyrected Cloud compatibility.
   */
  previewUrl?: string | ((doc: TDoc, opts: { locale?: string }) => string | null);

  /**
   * Defaults to `"postMessage"` (only supported mode for globals in v1).
   */
  previewMode?: "postMessage";
};
```

Schema serialization / `onSchemaFetch` must preserve `admin.previewUrl` and `admin.previewMode` for globals (strings only on Cloud, matching collections).

---

## 3. Scoped `postMessage` Protocol (`@dyrected/sdk` & `@dyrected/admin`)

Add optional scoping fields while keeping existing collection messages 100% backwards-compatible:

### Admin → Preview iframe
```ts
// Ready ack / draft update
{
  type: "dyrected-live-preview",
  data: Record<string, unknown>,
  scope?: "collection" | "global",
  slug?: string,
}

// Edit mode toggles (optionally scoped so only matching targets highlight)
{
  type: "dyrected-enter-edit-mode" | "dyrected-exit-edit-mode",
  scope?: "collection" | "global",
  slug?: string,
}
```

### Preview iframe → Admin
```ts
{
  type: "dyrected-live-preview-ready",
  scope?: "collection" | "global",
  slug?: string,
}

{
  type: "dyrected-element-clicked",
  path: string,
  scope?: "collection" | "global",
  slug?: string,
}
```

### Matching rules
- When a sender **includes** `scope` / `slug`:
  - A listener scoped to `{ global: "site-navigation" }` accepts **only** messages where `scope === "global" && slug === "site-navigation"`.
  - A listener with no scope (legacy collection page) accepts messages where `scope === undefined` OR `scope === "collection"`.
- When the Admin is previewing a **global** (`scope: "global", slug: "site-navigation"`):
  - `usePreviewFrame` always tags outgoing messages with `scope: "global", slug: "site-navigation"`.
  - `usePreviewFrame` ignores `dyrected-element-clicked` events that don't match `scope === "global" && slug === "site-navigation"`.
- When the Admin is previewing a **collection**:
  - `usePreviewFrame` tags outgoing messages with `scope: "collection", slug: collectionSlug`.
  - A global component on the same page (`useLivePreview({ initialData, global: "site-navigation" })`) **ignores** those updates and stays on its published data.
  - Clicking a footer element annotated with `data-dy-scope="global" data-dy-slug="site-navigation"` does **not** focus a homepage field with the same name (e.g. `body` or `links`).

---

## 4. Framework Hooks (`@dyrected/react`, `@dyrected/vue`, `@dyrected/nuxt`)

### `useLivePreview`
Extend `LivePreviewOptions<T>` in `packages/react/src/hooks/useLivePreview.ts` (and mirror in `packages/vue/src/composables/useLivePreview.ts`):

```ts
export interface LivePreviewOptions<T> {
  initialData: T;
  serverURL?: string;
  /** Optional global slug when previewing a global document alongside page content. */
  global?: string;
  /** Optional collection slug for strict matching when multiple collections share a view. */
  collection?: string;
}
```

Behavior:
- Derive `scope` (`global ? "global" : collection ? "collection" : undefined`) and `slug` (`global ?? collection`).
- Send `{ type: "dyrected-live-preview-ready", scope, slug }` on mount.
- Filter incoming `dyrected-live-preview` and edit-mode messages by matching `scope` and `slug`.
- On click/hover while edit mode is active:
  - For a **global** listener (`scope === "global"`), match only elements whose closest `[data-dy-path]` also matches `[data-dy-scope="global"][data-dy-slug="<slug>"]`.
  - For a **collection / unscoped** listener, **skip** elements inside `[data-dy-scope="global"]` so clicking a footer link never focuses a collection field.
- Emit `{ type: "dyrected-element-clicked", path, scope, slug }`.
- Ensure hover outline cleanup runs cleanly on unmount and on `dyrected-exit-edit-mode`.

### `useDyPath` & `DyPathProvider`
Extend `DyPathProvider` in `packages/react` (and Vue equivalent) to accept an optional scope:

```tsx
<DyPathProvider path="footerSections" scope="global" slug="site-navigation">
  {/* children calling useDyPath("product.0.href") emit:
      data-dy-path="footerSections.product.0.href"
      data-dy-scope="global"
      data-dy-slug="site-navigation" */}
</DyPathProvider>
```

And allow passing scope directly when there is no wrapper provider (e.g. a small `Navbar` or `Footer`):

```tsx
const dy = useDyPath({ global: "site-navigation" });
// dy("docsBaseUrl") -> {
//   "data-dy-path": "docsBaseUrl",
//   "data-dy-scope": "global",
//   "data-dy-slug": "site-navigation",
// }
```

Keep the existing string/empty-arg overloads (`useDyPath()` and `useDyPath("heading")`) unchanged for full backwards compatibility.

---

## 5. Admin UI (`packages/admin`)

### `use-preview-frame.ts` & `LivePreviewPane.tsx`
- Add optional `scope?: "collection" | "global"` and `globalSlug?: string` to `PreviewFrameOptions` and `LivePreviewPaneProps`.
- Pass `scope` and `slug` (`globalSlug ?? collectionSlug`) in outgoing `dyrected-live-preview`, `dyrected-enter-edit-mode`, and `dyrected-exit-edit-mode` messages.
- In `handleMessage`, ignore `dyrected-element-clicked` if `scope` / `slug` are present and do not match this pane's target.
- When `scope === "global"`, skip `createPreviewToken` (use `postMessage`).
- Update `usePreviewData(draft, collectionSlug)` so global drafts resolve `{{ globals.* }}` placeholders safely without requiring a collection slug.

### `packages/admin/src/pages/globals/editor-page.tsx`
- Resolve `previewUrl` from `global.admin?.previewUrl` using the same helper as collections (`resolvePreviewUrl`).
- When `previewUrl` is configured:
  - Offer the same split-pane preview toggle and desktop/mobile/zoom controls as `collections/edit-page.tsx`.
  - Mount `<LivePreviewPane scope="global" globalSlug={global.slug} previewUrl={previewUrl} mode="postMessage" data={formValues} onFieldFocus={handleFieldFocus} />`.
  - Wire `handleFieldFocus(path)` to switch to the right tab (e.g. `Header menus`, `Footer`, `Site links`), expand collapsed array/object items if needed, and focus/scroll the target field input.

### Internal link picker exclusion
- Keep `packages/admin/src/components/forms/fields/url-field.tsx` querying `collections` only so globals never appear as link targets.

---

## 6. CLI `doctor` Checks

Extend `packages/cli/src/doctor/local-checks.ts`:
- When a global defines `admin.previewUrl`:
  - Warn if it is not a relative path or expression (matching collection Cloud compatibility rules).
  - Warn if `admin.previewMode` is set to `"token"` (unsupported for globals in v1).

---

## 7. Security & Edge Cases

- **Origin verification:** Existing `resolveLivePreviewOrigin` and `event.source === iframeRef.current?.contentWindow` checks apply unchanged to global preview messages.
- **No accidental cross-updates:** Multiple preview hooks on one page (e.g. `/` rendering `home` + `Navbar` + `Footer`) never overwrite each other's state.
- **Nested fields & arrays:** Paths like `footerSections.product.0.href` or `featureLinks.2.description` follow the same dotted notation as collections; clicking opens the matching tab and expands the array item.
- **Non-blocking links inside preview:** While edit mode is active in `site-navigation` preview, clicking a header/footer `<a>` calls `e.preventDefault(); e.stopPropagation();` so the iframe focuses the link field instead of navigating away.
- **Backwards compatibility:** Existing collection-only frontends that ignore `scope` / `slug` continue working with zero changes.

---

## 8. Documentation & Skill Updates (after implementation)

1. `apps/docs`: Document `admin.previewUrl` on globals (when to use it for header, footer, announcement bars, and theme settings; how to scope `useLivePreview` and `useDyPath`; why non-visual globals should skip it). Follow `/api-doc-hitl` voice and verification rules.
2. `packages/knowledge/src/skill/references/frontend.md` & `SKILL.md`: Update the **Preview and click-to-edit** section to cover globals (header/footer/banners) and scoped `useLivePreview({ global })` + `useDyPath({ global })`. Regenerate with `pnpm --filter @dyrected/knowledge generate`.
3. `apps/www` (dogfooding): Add `admin: { previewUrl: "/" }` on `SiteNavigation` and wire `useLivePreview({ initialData, global: "site-navigation" })` + `useDyPath({ global: "site-navigation" })` in `Navbar` and `Footer`.

---

## 9. Rollout & Verification Status

1. [x] **Core & SDK types + protocol** (`@dyrected/core`, `@dyrected/sdk`) — `GlobalConfig.admin.previewUrl` / `previewMode`, `declarative-hooks.ts` validation with relative-path literal support, and unit tests in `packages/core/src/__tests__/global-preview-url.test.ts`.
2. [x] **React & Vue/Nuxt hooks** (`useLivePreview`, `useDyPath`, `DyPathProvider` / `provideDyPath`) — scoped updates, hover/click isolation (including ancestor `[data-dy-scope]` wrappers), Nuxt re-exports verified, and coexistence test in `packages/vue/src/composables/__tests__/scoped-preview.test.ts`.
3. [x] **Admin UI** (`usePreviewFrame`, `LivePreviewPane`, `globals/editor-page.tsx`, `form-engine.tsx` one-shot tab reveal) — unit tests and desktop (`1280×900`) + mobile (`390×844`) screenshot verification.
4. [x] **CLI `doctor` check** (`model.global-preview-token` warning and `model.global-preview-absolute-url` advice) with tests in `packages/cli/src/commands/__tests__/doctor-checks.test.ts`.
5. [x] **Docs & skill** (`apps/docs/content/docs/editor-experience/preview.mdx`, `apps/docs/content/docs/editor-experience/publishing/live-preview/client-side.mdx`, `packages/knowledge/src/skill/references/frontend.md`, generated artifacts refreshed).
6. [ ] **`apps/www` dogfooding** — blocked until the new `@dyrected/*` minor release is published to npm (`apps/www/Dockerfile` installs with `--frozen-lockfile` from npm).
