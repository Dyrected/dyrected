# Site-First Editor Entry & "Edit This Page" Bar Spec

**Status:** Proposed
**Written:** 2026-12-30
**Applies to:**
- `dyrected` (`@dyrected/core`, `@dyrected/admin`, `@dyrected/sdk`, `@dyrected/react`, `@dyrected/next`, `@dyrected/vue`, `@dyrected/nuxt`, `@dyrected/knowledge`, `apps/docs`)
- `dyrected-pro` (`apps/cloud` `onSchemaFetch` forwarding & CORS/handoff origin checks)

**Related docs & code:**
- [packages/admin/src/index.tsx](../packages/admin/src/index.tsx) (`RootLandingRoute`)
- [packages/admin/src/providers/dyrected-provider.tsx](../packages/admin/src/providers/dyrected-provider.tsx) (token persistence: `localStorage.dyrected_token` + `document.cookie`)
- [packages/admin/src/components/live-preview/LivePreviewPane.tsx](../packages/admin/src/components/live-preview/LivePreviewPane.tsx)
- [packages/admin/src/pages/collections/edit-page.tsx](../packages/admin/src/pages/collections/edit-page.tsx)
- [packages/core/src/types/admin.ts](../packages/core/src/types/admin.ts) (`AdminConfig`)
- [apps/docs/content/docs/editor-experience/preview.mdx](../apps/docs/content/docs/editor-experience/preview.mdx)
- [apps/docs/content/docs/editor-experience/hand-off-to-editors.mdx](../apps/docs/content/docs/editor-experience/hand-off-to-editors.mdx)

---

## 1. Problem Statement

Non-technical clients routinely skip using their CMS after launch and email the developer for tiny copy or image edits instead. Two friction points cause this:

1. **The first screen after login looks like a database, not their website.** `RootLandingRoute` (`packages/admin/src/index.tsx`) sends every user to `<Dashboard />` unless `admin.homePage` points to a custom page slug. Clients bounce off tables and collection lists when all they wanted was to change a headline on their homepage.
2. **Clients forget `/admin` exists.** There is no quiet, signed-in-only entry point on the live site itself that opens the exact page they are looking at straight in preview mode.

---

## 2. Goals & Non-Goals

### Goals

- **Site-first landing view:** Allow `dyrected.config.ts` to send editors straight to the **live preview** of a configured homepage (a global or a document), with a one-click toggle between **Preview** and **Form**.
- **Per-role landing targets:** Let admins still land on `<Dashboard />` while non-technical editors land on their homepage preview.
- **Quiet "Edit this page" floating pill (`<DyrectedEditBar />`):** Show a minimal button on the live site **only for signed-in editors**, deep-linking straight to that page's document/global in `/admin` with preview open.
- **Zero exposure & near-zero overhead for strangers:** Regular visitors must never see the button, must never download heavy admin code, and must never trigger unnecessary authenticated API calls.
- **Cloud-safe & self-hosted safe:** Work cleanly both when `/admin` is same-origin (`example.com/admin`) and when Cloud hosts `/admin` on a separate origin (`<slug>.dyrected.app/admin`).
- **Full framework parity (React, Next.js, Vue, Nuxt):** Keep all logic in `@dyrected/sdk` and `@dyrected/admin` so framework packages only ship thin wrappers.

### Non-Goals

- **Not a replacement for the real admin.** Clicking "Edit this page" opens the real `/admin` route (or embedded drawer in a later phase) — it does not build a second look-alike editor.
- **Not a security boundary.** The floating button only improves UX; real authorization always stays in `AuthGate`, collection/global `access` rules, and server-side token verification.
- **Not Git-commit editing.** All edits continue flowing through Dyrected's normal draft/publish APIs and workflows.

---

## 3. Core Question: How Do We NOT Show "Edit This Page" to Strangers?

Because Dyrected supports two hosting topologies, the auth check **must** handle both without relying on third-party cookies:

### Case A — Same-origin (Self-hosted, or Cloud with embedded `/admin` at `example.com/admin`)

Today, `packages/admin/src/providers/dyrected-provider.tsx` stores `dyrected_token` in `localStorage` and also checks `document.cookie` for `__dyrected_token` / `dyrected_token`.

1. On admin login, set a lightweight, non-sensitive **session indicator cookie** on the site origin:
   - `dy_edit_hint=1; Path=/; SameSite=Lax; Secure` (omits `Secure` only on `http://localhost`).
   - Clear it on logout and when token refresh fails.
   - **Why a hint cookie?** It avoids a network call for 99.9% of visitors (strangers have no cookie, so `<DyrectedEditBar />` returns `null` immediately with zero API requests and no flash).
2. When `dy_edit_hint=1` is present, **verify the real session** before rendering the button:
   - Call `GET /api/auth/me` (or check token validity + expiration).
   - If the response is `401` or the user lacks edit access, clear `dy_edit_hint` and keep the button hidden.
3. For SSR frameworks, provide a tiny server hint check so strangers don't even mount the client component:
   - **Next.js App Router (`@dyrected/next`):** `hasDyrectedEditHint()` using `cookies()`.
   - **Nuxt (`@dyrected/nuxt`):** `useDyrectedEditHint()` using `useCookie("dy_edit_hint")` (or Nitro `getCookie(event, "dy_edit_hint")`).

### Case B — Cross-origin (Cloud hosted admin at `<slug>.dyrected.app/admin`, site at `www.example.com`)

Browsers block `localStorage` and third-party cookies across origins, so `www.example.com` **cannot** directly inspect `<slug>.dyrected.app`'s session. Do **not** use hidden iframes or third-party cookies to probe auth.

Instead, use a **one-time signed handoff** into a **first-party cookie** on the live site:

1. **Trigger:** When an editor clicks **Open live site** from `/admin` (or immediately after login when `editBar.enabled` is true), the admin requests a short-lived signed handoff token (`POST /api/admin/edit-bar/handoff`, TTL 60 seconds, bound to the configured `siteUrl` / allowed CORS origin).
2. **Redirect:** The admin links to:
   `https://www.example.com/?dy_edit_token=<signed_one_time_token>`
   (or a clean callback route like `/api/dyrected/edit-bar?token=...` via the `@dyrected/next` or `@dyrected/nuxt` Nitro route helper).
3. **Verify & set first-party cookie:**
   - Server route (or client-side SDK exchange) verifies the short-lived token with Dyrected, strips `dy_edit_token` from the URL (`history.replaceState` / `302`), and sets a **first-party cookie** on `www.example.com`:
     - `dy_edit_hint=1; Path=/; SameSite=Lax; Secure; Max-Age=604800` (7 days default, configurable).
   - Optional: store the user's editor role/expiry in an HMAC-signed cookie verified on the frontend server so strangers can never spoof it locally.
4. **Logout / expiry:**
   - Clicking **Hide** on the bar clears `dy_edit_hint` for the session (or sets `Max-Age=0` on "Sign out of Edit Bar").
   - When the editor clicks **Edit this page**, the link goes straight to `<adminUrl>/collections/:slug/:id/edit?view=preview`. If their real admin session has expired, `AuthGate` simply asks them to sign in and returns them to that exact page.

### Security Guarantees

| Threat | Mitigation |
| --- | --- |
| Stranger manually sets `document.cookie = "dy_edit_hint=1"` | They only see a floating button linking to `/admin/...`, which requires real auth via `AuthGate`. Zero draft data or admin metadata is exposed. |
| Stranger guesses `?dy_edit_token=...` | Short-lived (60s), cryptographically signed, single-use, scoped to configured `siteUrl` / allowed origins. |
| Token leaks in Referer / browser history | Stripped immediately via `302` redirect (server route) or `history.replaceState` (client fallback). |
| Button appears inside the Live Preview `iframe` | Guard with `if (window.self !== window.top) return null`. |
| Button appears in print / PDF exports | Add `print:hidden` / `@media print { display: none }`. |
| Performance cost for normal visitors | No cookie → returns `null` before fetching anything or lazy-loading the pill UI. |

---

## 4. Feature 1 — Site-First Landing View

### 4.1 Configuration Contract (`@dyrected/core`)

Extend `AdminConfig` in `packages/core/src/types/admin.ts` without breaking existing `homePage?: string`:

```ts
export type AdminLandingTarget =
  | { type: "dashboard" }
  | { type: "customPage"; slug: string }
  | {
      type: "global";
      slug: string;
      /** Initial view when landing. Defaults to "preview" when previewUrl is set. */
      view?: "preview" | "form";
    }
  | {
      type: "document";
      collection: string;
      /** Either a fixed document ID or a simple slug lookup (e.g. "home"). */
      id?: string;
      slug?: string;
      view?: "preview" | "form";
    };

export interface AdminEditBarConfig {
  /** Enable the signed-in "Edit this page" handoff & floating bar helpers. Defaults to false. */
  enabled: boolean;
  /** Optional public admin origin override (for Cloud or custom admin subdomains). */
  adminUrl?: string;
  /** Button label shown to signed-in editors. Defaults to "Edit this page". */
  label?: string;
  /** First-party hint cookie TTL in seconds. Defaults to 604800 (7 days). */
  cookieMaxAgeSeconds?: number;
}
```

Add to `AdminConfig`:

```ts
export interface AdminConfig {
  // ...existing fields...
  /** Optional default landing target after login. Takes precedence over homePage. */
  defaultLanding?: AdminLandingTarget;
  /**
   * Optional per-role landing overrides, keyed by role name (e.g. "editor", "admin").
   * Useful for sending editors straight to their homepage preview while admins keep the dashboard.
   */
  landingByRole?: Record<string, AdminLandingTarget>;
  /** Configuration for the signed-in-only "Edit this page" bar on the live site. */
  editBar?: AdminEditBarConfig;
}
```

**Cloud serialization rule:** Every field above is plain JSON (no functions), so it serializes cleanly to Dyrected Cloud.

**Cloud `onSchemaFetch` requirement:** Update `dyrected-pro/apps/cloud/src/config.ts` so `admin.defaultLanding`, `admin.landingByRole`, and `admin.editBar` are forwarded to the admin schema response rather than dropped.

### 4.2 Routing & Precedence (`packages/admin`)

Update `RootLandingRoute` in `packages/admin/src/index.tsx`:

1. Match `landingByRole[role]` (using the user's normalized roles from `useDyrected()`).
2. Otherwise use `schemas.admin.defaultLanding`.
3. Otherwise fall back to existing `schemas.admin.homePage`.
4. Otherwise render `<Dashboard />`.

For `type: "document"` with `slug` (no fixed `id`), resolve the matching document ID via a guarded `useEffect` / `useQuery`:
- If found and readable → `<Navigate to="/collections/:collection/:id/edit?view=preview" replace />`.
- If missing, forbidden (`403`), or no `previewUrl` → fall back gracefully to `<Dashboard />` (never loop or show a 404).

For `type: "global"`:
- `<Navigate to="/globals/:slug/edit?view=preview" replace />`.

**Escape hatch:** Users can always click **Dashboard** or any allowed item in the sidebar (if their Role Menu permits it) to leave preview mode.

### 4.3 Preview-First Layout & Toggle

In `edit-page.tsx` and `editor-page.tsx`:

- Support `?view=preview` and `?view=form` query params (initial state only, synced cleanly without calling `setState` during render).
- When `view=preview` and a `previewUrl` is configured:
  - Open **full-width live preview** by default (collapsible form drawer/sidebar toggled via a clear **Edit fields** / **Preview** switch in the toolbar).
  - Keep existing **click-to-edit** (`useDyPath` → opens the form drawer and focuses that exact field automatically!).
  - On desktop (`1280x900`), editors see their full site first; clicking any headline or image slides the form right to that field.
  - On mobile (`390x844`), show one clear segmented toggle: **Preview | Edit**.

---

## 5. Feature 2 — Quiet "Edit This Page" Floating Bar (`@dyrected/sdk`, `@dyrected/react`, `@dyrected/next`, `@dyrected/vue`, `@dyrected/nuxt`)

### 5.1 Shared Core in `@dyrected/sdk`

Because `@dyrected/admin` is shared across all frameworks, Features 1, 3, and 4 work automatically in React, Next.js, Vue, and Nuxt. For the live-site floating bar and thumbnail capture, keep all shared logic in **`@dyrected/sdk`**:

- Edit-hint cookie helpers (`hasEditHintCookie`, `clearEditHintCookie`)
- Handoff token exchange helper (`exchangeEditBarToken`)
- Edit URL builder (`buildEditUrl(adminUrl, target)`)
- Thumbnail capture `postMessage` listener (`createThumbnailCaptureBridge`)
- Comment / `change_request` submission helper (`client.comments.*`)

### 5.2 Target Registration

Pages already using `useLivePreview` (in `@dyrected/react`, `@dyrected/vue`, or `@dyrected/nuxt`) automatically know what they are rendering:
- `{ scope: "collection", slug: collectionSlug, documentId }`
- `{ scope: "global", slug: globalSlug }`

Expose a lightweight target registry in each framework package (`DyrectedEditTargetContext` in React, `provide`/`inject` symbol in Vue/Nuxt) so `<DyrectedEditBar />` automatically picks up the active page's target without duplicating config.

For pages with both a global (header/footer) and a collection (`pages`), prefer the **collection document** as the primary button target, with an optional compact menu item for registered globals (e.g. "Edit header").

### 5.3 Component API (Next.js / React & Nuxt / Vue)

```tsx
// Next.js App Router: app/layout.tsx
import { DyrectedEditBar } from "@dyrected/next";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <body>
        {children}
        <DyrectedEditBar adminUrl="/admin" />
      </body>
    </html>
  );
}
```

```vue
<!-- Nuxt: app.vue (or Vue: App.vue importing from "@dyrected/vue") -->
<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <DyrectedEditBar admin-url="/admin" />
</template>
```

Props (same semantics across React, Next.js, Vue, and Nuxt):
- `adminUrl` (`admin-url` in Vue/Nuxt) — Defaults to `"/admin"` (self-hosted), `NEXT_PUBLIC_DYRECTED_ADMIN_URL` (Next.js), or `runtimeConfig.public.dyrected.adminUrl` (Nuxt).
- `label` — Defaults to `"Edit this page"`.
- `position` — `"bottom-right" | "bottom-left"`. Defaults to `"bottom-right"`.
- `verifySession` (`verify-session`) — Defaults to `true` on same-origin (validates `/api/auth/me` when `dy_edit_hint=1` is present).

**Nuxt module integration (`packages/nuxt/src/module.ts`):**
- Auto-register `<DyrectedEditBar />` as a component (`packages/nuxt/src/runtime/components/DyrectedEditBar.vue`).
- Auto-import `useDyrectedEditHint`.
- Optionally register the handoff callback Nitro handler inside `packages/nuxt/src/runtime/server/handler.ts`.

### 5.3 Visual Behavior

- Quiet, single compact pill: pencil icon + **"Edit this page"** + tiny `×` dismiss icon.
- High contrast in both light and dark modes, subtle shadow, `z-index` below modals.
- Clicking `×` hides it for the current tab session (`sessionStorage`); a secondary menu item ("Turn off Edit Bar") clears `dy_edit_hint`.
- Automatically suppressed when:
  - `dy_edit_hint` cookie is absent.
  - `window.self !== window.top` (inside the Live Preview iframe).
  - Print media (`@media print`).
  - No target is registered on the current route (unless fallback `fallbackUrl` is provided to open `adminUrl` root).

---

## 6. Post-Login Redirect Preservation

When an editor clicks **Edit this page** while their admin session is expired:
1. They hit `/admin/collections/pages/123/edit?view=preview`.
2. `AuthGate` renders the login page while preserving the intended path (`returnTo` in router state or sanitized relative query param).
3. After signing in, they land directly on `/collections/pages/123/edit?view=preview` — never dumped back onto the Dashboard.
4. Reject any absolute URL or `//` open-redirect value in `returnTo`.

---

## 7. Feature 3 — Polymorphic Comments & "Ask My Developer" (`__comments`)

Instead of a separate table just for developer requests, Dyrected uses **one polymorphic system collection (`__comments`)** so editors, clients, and developers can leave threaded comments or change requests on **anything** in the CMS:

- A **collection document (row)** (`pages` → doc `123`)
- A **specific field** on a document (`hero.title`)
- A **specific block** inside a blocks field (anchored by stable `blockId` so reordering blocks never moves or orphans the comment)
- A **global** (`site-settings`)
- A **specific field or block inside a global** (`footer.links[0].label`)

**"Ask my developer"** is simply a comment with `kind: "change_request"` pinned to whatever document, global, field, or block the editor was looking at.

### 7.1 Polymorphic Schema (`__comments`)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | `text` (PK) | UUID |
| `targetType` | `"collection" \| "global"` | What kind of resource the comment is pinned to |
| `targetSlug` | `text` | Collection slug (e.g. `"pages"`) or global slug (e.g. `"header"`) |
| `documentId` | `text \| null` | Required when `targetType === "collection"`; `null` for globals |
| `fieldPath` | `text \| null` | Optional dot/bracket path (e.g. `"hero.headline"`, `"sections[2].title"`) |
| `blockId` | `text \| null` | Optional stable ID of a block item. Preferred over numeric index when resolving block comments after reordering |
| `parentId` | `text \| null` | For threaded replies (references `__comments.id`) |
| `kind` | `"comment" \| "change_request"` | `"change_request"` surfaces in the developer's open requests queue and triggers notifications |
| `status` | `"open" \| "resolved"` | Defaults to `"open"` |
| `body` | `text` | Plain text / simple markdown message |
| `attachments` | `json` (optional) | Uploaded media IDs / screenshots |
| `authorId` | `text` | User ID of commenter |
| `authorCollection` | `text` | Auth collection slug (e.g. `"__admins"`, `"users"`) |
| `authorName` | `text` | Snapshot display name |
| `authorEmail` | `text` | Snapshot email |
| `context` | `json` | Auto-captured metadata: `{ pageUrl, previewUrl, viewport, thumbnailUrl }` |
| `resolvedBy` | `text \| null` | User ID who marked resolved |
| `resolvedAt` | `timestamp \| null` | When marked resolved |
| `createdAt` / `updatedAt` | `timestamp` | Standard timestamps |

**Recommended index:** `(targetType, targetSlug, documentId, status)` and `(kind, status, createdAt)`.

**Visibility:** Like `__audit` and `_dyrected_ai_*`, `__comments` is a reserved system collection — hidden from the default content sidebar, Trash, and MCP write tools unless explicitly viewed in the Comments / Requests panel.

### 7.2 Anchoring to Blocks Without Losing Comments on Reorder

When a user clicks a block in Live Preview or the form editor and leaves a comment:
- Save **both** `fieldPath` (for human readability) and `blockId` (the block's stable ID if present).
- When displaying pins/badges, match by `blockId` first and fall back to `fieldPath`.
- If a field or block is later removed from the schema, the comment stays attached to the parent document/global marked *"Archived field (`hero.oldTitle`)"* — never silently dropped.

### 7.3 Where It Appears

- **Preview / Editor toolbar:** Quiet comment count badge + *"Ask my developer"* button (`kind: "change_request"`).
- **Per-field / per-block indicator:** Subtle comment dot on fields or blocks with open comments; clicking opens that thread.
- **Inside `<DyrectedEditBar />` on the live site:** Secondary menu item next to *"Edit this page"* so a client can leave a pinned comment or developer request right from the live page.
- **Inbox / Open Requests view (admin):** Filtered view of all `open` comments and `change_request` threads across collections and globals, with one-click deep links straight to `/admin/.../edit?view=preview&focus=<fieldPath>`.

### 7.4 Access Control & Safety

- **Target-inherited reads:** Reading comments for `(targetType, targetSlug, documentId)` **must** verify the caller has `read` access to that target collection/global (and row-level `where` access for the document). Never leak comments attached to forbidden records.
- **Creating comments:** Requires an authenticated user with `read` access to the target (and `comments.enabled !== false`).
- **Resolving / deleting:** Authors can edit/delete their own comments; admins (or users with `update` access to the target) can resolve any thread.
- **Cross-site safety:** Scope queries to the active project/site and tenant (`multiTenant`) on Cloud.

### 7.5 Visual Comment Pins on the Live Page & Live Preview

Developers and editors can see open comments **directly on the page** (not only in forms or an inbox list) by reusing the DOM paths already tagged by `useDyPath` for click-to-edit:

- **Inside Live Preview (`LivePreviewPane`):**
  - Toolbar toggle shows open count (e.g. `Comments (3)`).
  - The admin sends `{ type: "dyrected-comments-overlay", enabled, comments }` over `postMessage` to the preview `iframe`.
  - The shared `@dyrected/sdk` overlay helper (wired in `@dyrected/react`, `@dyrected/vue`, and `@dyrected/nuxt`) places numbered pins next to elements matching `blockId` or `fieldPath`.
  - Comments without a matching DOM element (page-level comments or removed/archived fields) appear in a compact **"Page comments"** pill rather than disappearing.
  - Clicking a pin opens the thread right beside the element — developers can reply, mark resolved, or click **Jump to field** to open the form at that exact path.
- **Directly on the Live Site (signed-in only, via `<DyrectedEditBar />`):**
  - Uses the exact same `dy_edit_hint` + session verification rule from Section 3 — **never shown to strangers**.
  - A compact `Comments (n)` toggle in `<DyrectedEditBar />` turns the pins on/off over the live page.
  - An **"Add comment"** mode lets editors/devs click any element on the live page to drop a new `comment` or `change_request` pinned to that `fieldPath` / `blockId`.
- **Resolved state:** Resolved threads hide from the default pin overlay, with a **Show resolved** toggle for history.

### 7.6 Configuration & Notifications

Configure in `admin.comments` (plain JSON, Cloud-safe):

```ts
export interface AdminCommentsConfig {
  /** Enables polymorphic comments & "Ask my developer" threads. Defaults to false. */
  enabled: boolean;
  /** Label for the change-request button. Defaults to "Ask my developer". */
  requestLabel?: string;
  /** Optional email address(es) to notify on new change_request (or @mention). */
  notifyEmails?: string[];
  /** Optional webhook URL (Slack, Discord, Linear, custom) fired on new change_request. */
  webhookUrl?: string;
  /** Optional per-collection/global opt-out slugs. */
  excludeCollections?: string[];
  excludeGlobals?: string[];
}
```

- **Cloud safety:** Uses standard `fetch()` and the existing email provider — zero Node-only dependencies.

---

## 8. Feature 4 — Page Cards with Screenshots (Without Installing Chrome in `@dyrected/core`)

Showing a grid of visual **page cards** instead of a plain table makes non-technical editors instantly recognize *Home*, *About*, *Pricing*, etc.

> **Short answer on Chrome:** Do **not** install Playwright, Puppeteer, or Chromium in `@dyrected/core`. It adds ~300 MB+, breaks serverless deployments, and cannot run inside Dyrected Cloud V8 isolates. You can still get visual page cards on every edit cleanly using one of the three zero-Chrome approaches below.

### 8.1 Comparison of Zero-Chrome Approaches

| Approach | How it works | Pros | Cons |
| --- | --- | --- | --- |
| **A. Client-side capture on save (Recommended for per-edit snapshots)** | While Live Preview is open and the editor clicks Save/Publish, the admin posts `{ type: "dyrected-capture-thumbnail" }` to the preview `iframe`. A tiny optional helper in `@dyrected/sdk` (wired into both `@dyrected/react` and `@dyrected/vue`/`@dyrected/nuxt`, lazy-loading e.g. `modern-screenshot` / `html-to-image`) captures a small compressed WebP/JPEG blob (~30–80 KB) and uploads it to media storage. | Zero server Chrome, zero API cost, works on `localhost` and staging sites, captures the *exact* draft edit immediately. | Imperfect on cross-origin images without CORS, some CSS filters, or `<video>`/`<canvas>`. Only runs when saved while preview is open. |
| **B. Pluggable HTTP Screenshot Adapter (Best for guaranteed crisp published thumbnails)** | On publish (debounced in background), `@dyrected/core` calls an optional `screenshot.provider` via plain `fetch()` (e.g., Cloudflare Browser Rendering, ScreenshotOne, Urlbox, or your own external Playwright worker) and stores the returned image. | Works in Cloud V8 isolates, reliable rendering, updates even for API/MCP edits with no browser open. | Requires an external API/service (cost or quota). Cannot reach `localhost` without a tunnel. |
| **C. Scaled Live Mini-Iframe Fallback (Zero storage, zero API cost)** | Cards without a saved thumbnail render a lazy-loaded, non-interactive `iframe` (`transform: scale(0.25)`, `pointer-events: none`) gated by `IntersectionObserver` and a concurrency cap (e.g. max 6 active iframes). | Zero setup, zero storage, always fresh, works out of the box when `previewUrl` is configured. | Heavier on large lists (mitigated by concurrency cap + clean title/URL placeholder for off-screen cards). Needs `frame-ancestors` allowed (same as Live Preview). |

### 8.2 Default Cards Rule (Any Collection with `previewUrl`)

Cards view is **not** limited to a collection named `pages`:

- **Has `admin.previewUrl` (and no explicit `views` override):** Default to **`cards`** layout in `ensureDefaultView` (`packages/admin/src/providers/dyrected-provider.tsx`) — covers `pages`, `services`, `case-studies`, `landing-pages`, `products`, `posts`, etc.
- **No `admin.previewUrl`:** Keep **`table`** as the default (`users`, `leads`, `orders`, `redirects`, `tags`).
- **Always show a `Cards | Table` switcher** and remember the editor's choice per collection in user preferences (so someone managing 120 blog posts can switch to Table once and keep it).
- **Explicit config always wins:** If a developer configures `views` explicitly, respect that layout.

### 8.3 Recommended Hybrid Architecture

1. **Zero-config default:** Card view shows the **stored thumbnail** if one exists, otherwise falls back to a **lazy-loaded scaled mini-iframe** (capped at 6 active frames at a time) or a clean placeholder card (title, slug, status badge, last updated).
2. **Per-edit capture (opt-in, zero server cost):** Enable client-side capture inside `LivePreviewPane` so saving while preview is open silently refreshes that document's thumbnail in the background (best-effort; any CORS taint error fails silently and never blocks Save).
3. **Server-side adapter (opt-in, Cloud-safe):** Allow `admin.thumbnails.providerUrl` (or a `fetch`-based adapter config) for teams that want crisp thumbnails generated on every published edit via Cloudflare Browser Rendering or a third-party screenshot API.
4. **Storage:** Store only **one latest thumbnail per document** (plus optional `previousThumbnailUrl` or opt-in history) as a small WebP (`maxWidth: 640px`, quality `0.7`) so storage stays tiny. Old thumbnails are replaced/cleaned up on overwrite to avoid orphaned files.
5. **Reuses existing Cards View:** Build on top of Dyrected's existing `cards-view.mdx` layout rather than inventing a parallel list system.

```ts
export interface AdminThumbnailsConfig {
  /** Enable page card thumbnails for collections with previewUrl. Defaults to false. */
  enabled: boolean;
  /** Capture a thumbnail from the open Live Preview iframe on save/publish. Defaults to true when enabled. */
  captureOnPreviewSave?: boolean;
  /** Show lazy-loaded scaled iframe previews when no saved thumbnail exists. Defaults to true. */
  liveIframeFallback?: boolean;
  /** Max concurrent live mini-iframes on screen in card view. Defaults to 6. */
  maxLiveIframes?: number;
  /** Optional external HTTP screenshot service URL (e.g. Cloudflare Browser Rendering worker). */
  providerUrl?: string;
}
```

---

## 9. Implementation Phases

1. **Phase 1 — Core types & Cloud forwarding**
   - Add `AdminLandingTarget`, `AdminEditBarConfig`, `AdminCommentsConfig`, `AdminThumbnailsConfig`, `defaultLanding`, `landingByRole`, `editBar`, `comments`, and `thumbnails` to `packages/core/src/types/admin.ts`.
   - Forward them in `dyrected-pro/apps/cloud/src/config.ts` (`onSchemaFetch`).
2. **Phase 2 — Site-first landing & preview-first toggle (`@dyrected/admin`)**
   - Update `RootLandingRoute` (`packages/admin/src/index.tsx`) with `landingByRole` → `defaultLanding` → `homePage` → `<Dashboard />` precedence.
   - Add `?view=preview|form` support and full-width preview toggle to `edit-page.tsx` and `editor-page.tsx`.
   - Preserve sanitized `returnTo` across `AuthGate` login.
   - Set/clear same-origin `dy_edit_hint` cookie on login/logout.
3. **Phase 3 — Shared `@dyrected/sdk` helpers, Handoff endpoint & `<DyrectedEditBar />` (React, Next.js, Vue, Nuxt)**
   - Add cookie, handoff, edit-URL, and thumbnail-capture bridge helpers to `@dyrected/sdk`.
   - Add `POST /api/admin/edit-bar/handoff` + verify endpoint (plus `@dyrected/next` route helper and `@dyrected/nuxt` Nitro handler) for cross-origin Cloud sites.
   - Add `<DyrectedEditBar />` and edit-target registration to `@dyrected/react` (re-exported from `@dyrected/next`) and `@dyrected/vue` (auto-registered in `@dyrected/nuxt` with `useDyrectedEditHint`).
   - Wire "Open live site" in `LivePreviewPane.tsx` to append the signed handoff token when `editBar.enabled` is true.
4. **Phase 4 — Polymorphic `__comments` & "Ask my developer"**
   - Register `__comments` reserved system collection + indexed CRUD/resolve endpoints in `@dyrected/core` with target-inherited access checks (both collections and globals, plus `fieldPath` + `blockId`).
   - Add thread panel, field/block comment dots, and *"Ask my developer"* (`kind: "change_request"`) trigger in `LivePreviewPane`, form fields/blocks, global editor, and `<DyrectedEditBar />`.
   - Fire optional email/webhook notifications with deep links (`/admin/.../edit?view=preview&focus=<fieldPath>`).
5. **Phase 5 — Page Card Thumbnails (Zero-Chrome) & Cards Default**
   - Update `ensureDefaultView` (`packages/admin/src/providers/dyrected-provider.tsx`) to default collections with `admin.previewUrl` to `cards` layout (when no explicit `views` override is set).
   - Add lazy-loaded scaled mini-iframe fallback with `IntersectionObserver` + concurrency cap to Cards View.
   - Wire opt-in `postMessage` client-side thumbnail capture on save/publish via `@dyrected/sdk` into both `@dyrected/react` and `@dyrected/vue`/`@dyrected/nuxt` `useLivePreview` + upload/replace endpoint in `@dyrected/core`.
   - Add optional HTTP `providerUrl` hook for external screenshot services (Cloudflare Browser Rendering / ScreenshotOne / custom worker).
6. **Phase 6 — Docs, Skill, Doctor & Visual Verification**
   - Update `apps/docs/content/docs/editor-experience/preview.mdx`, `cards-view.mdx`, and `hand-off-to-editors.mdx`.
   - Update `packages/knowledge/src/skill/references/frontend.md`.
   - Add `dyrected doctor` checks:
     - `defaultLanding` / `landingByRole` target exists and has `previewUrl` when `view: "preview"`.
     - `editBar.enabled: true` has `siteUrl` / allowed CORS origin configured on Cloud.
     - `comments.enabled: true` has email provider or `webhookUrl` configured (advice if neither).
     - `thumbnails.providerUrl` (when set) uses HTTPS.
   - Unit tests (`vitest run`) + `tsc --noEmit` + Playwright screenshots at `1280x900` and `390x844` (landing preview, toggled form drawer, floating pill, comment thread & "Ask my developer" modal, cards view).

---

## 10. Open Questions

1. **Default behavior for new projects:** Should `dyrected init` leave editors on `<Dashboard />` by default, or generate `landingByRole: { editor: { type: "document", collection: "pages", slug: "home", view: "preview" } }` when a `pages` collection exists?
2. **Cookie naming for multi-site local dev:** Should `dy_edit_hint` be scoped with a short site/project suffix (e.g. `dy_edit_hint_<projectId>`) so two local apps on different ports/subdomains don't collide?
3. **Thumbnail retention:** Store only the **latest** thumbnail per page (recommended to keep storage small), or keep one thumbnail per audit version?
4. **Magic link / passwordless option:** Out of scope here, but worth tracking separately as a follow-up to remove password-reset friction for occasional editors.
