# MCP Server, Git Auto-Deploy & Zero-Terminal AI Builder Spec

**Status:** Proposed
**Written:** 2026-12-29
**Applies to:**
- `dyrected` (`@dyrected/core`, `@dyrected/admin`, `@dyrected/sdk`, `@dyrected/cli`, `@dyrected/knowledge`, `apps/docs`)
- `dyrected-pro` (`apps/cloud`, `apps/dashboard`, `apps/www`)

**Related & superseded specs:**
- **Supersedes Section 4 of** [ai-first-architecture-spec.md](./ai-first-architecture-spec.md) (replaces the standalone local `@dyrected/mcp` package and deprecated `sync:schema` tool with a core Streamable HTTP MCP server + global Cloud OAuth gateway)
- Builds on [trash-and-retention-spec.md](./2026-11-30/trash-and-retention-spec.md) (soft-delete only for agents; `restore` gated by access)
- Builds on [project-api-keys-spec.md](file:///Users/busola/Work/dyrected-pro/specs/project-api-keys-spec.md) (key prefixes, SHA-256 hashing, rotation, single-display secret rule)
- Builds on [unified-schema-storage-and-deploy-spec.md](file:///Users/busola/Work/dyrected-pro/specs/unified-schema-storage-and-deploy-spec.md) (`POST /cloud/workspaces/sites/:siteId/deployments` remains the single deploy path)

---

## 1. Problem Statement

Two gaps block AI-assisted workflows on Dyrected today:

1. **Zero-terminal AI app builders hit a wall immediately.**
   - On `www.dyrected.com` (`apps/www/src/modules/home/content/home.ts` and `StartCommand.tsx`), the hero only offers **Terminal** (`npx dyrected init`) and **AI agent** (`npx skills add dyrected/agent-skills@dyrected`). Users in Lovable, Bolt, v0, or Replit cannot run shell commands as step 1.
   - `SETUP_PROMPT_CLOUD` in `@dyrected/knowledge` still embeds `npx skills add ...`, assumes URL fetching works, and stalls at Stage 4 because `npx dyrected deploy` requires a CLI.
   - Meanwhile, `docs.dyrected.com` already has a `Copy setup prompt` button and `www.dyrected.com/guide` already separates builders from developers — the homepage surfaces neither.

2. **After a site is converted to Dyrected, external agents cannot read or edit live content.**
   - Once text and images move into Dyrected, the agent that built or maintains the site has to stop and ask the user to type every content change into the admin manually.
   - Dyrected already has a solid tool layer in `@dyrected/core/src/services/ai-tools.ts` (schema inspection, querying, search, aggregation, and human-in-the-loop `propose*` mutations), but it is only exposed to the in-admin AI assistant — not to external agents over MCP.

---

## 2. Goals & Non-Goals

### Goals

- **Zero-terminal onboarding** for Lovable, Bolt, v0, and Replit users: start from a prompt on `www.dyrected.com`, deploy schema changes automatically from GitHub, and manage content through MCP.
- **One MCP engine in `@dyrected/core`** (not in `@dyrected/admin` and not duplicated in Cloud) so both **self-hosted** and **Cloud** apps expose the same schema-aware tools, access rules, hooks, workflows, validation, and audit logs.
- **Global Cloud OAuth gateway (`mcp.dyrected.com`)** wrapping the core MCP engine so Cloud users connect once via OAuth instead of copying tokens for every project.
- **Preserve both editing workflows:**
  - Keep the safe **human-in-the-loop proposal mode** (`propose*` edits reviewed in Admin).
  - Add an opt-in **direct edit mode** (creates/updates drafts by default, with optional explicit `publish` scope) so agents can edit content right after migrating a page.
- **Keep one deploy path:** Git auto-deploy feeds directly into `POST /cloud/workspaces/sites/:siteId/deployments` and `pluginService.activate()`.
- **Full repository completeness:** docs, skill reference, `dyrected doctor` checks, Cloud isolate/runtime tests, and actionable error messages.

### Non-Goals

- **No URL-to-`dyrected.config.ts` scraper.** Rendered HTML cannot reveal framework boundaries, dynamic routes, interactive state, or component structure; the setup prompt running inside the builder that owns the repo is strictly better. (A marketing-only preview on `www.dyrected.com` is out of scope.)
- **No schema/code mutations through MCP.** Schema, hooks, access rules, and frontend layout stay in Git (`dyrected.config.ts`) and deploy through the single deployment path.
- **No hard deletes through MCP.** Agents may move records to Trash (`trashDocument`) and restore them (`restoreDocument`), never permanently purge them.
- **No browser-safe publishable keys (`dy_pk_`) for MCP writes.**
- **No automatic deploys from preview/PR branches** onto a project's live Cloud deployment.

---

## 3. Architecture Overview

Two clean planes, zero duplication:

```mermaid
flowchart LR
  subgraph Builders["AI Builders & Coding Agents"]
    L["Lovable / Bolt / v0"]
    C["Claude / Cursor / Windsurf"]
  end

  subgraph CodePlane["Code & Schema Plane (Git)"]
    GH["GitHub Repo\n(dyrected.config.ts)"]
    GD["Git Auto-Deploy\n(Workflow / Build Runner)"]
    DEP["POST /deployments\n(pluginService.activate)"]
  end

  subgraph ContentPlane["Content Plane (MCP)"]
    GW["Cloud MCP Gateway\n(mcp.dyrected.com + OAuth 2.1)"]
    CORE["@dyrected/core\nPOST /api/mcp\n(Streamable HTTP)"]
    TOOLS["Shared Tool Engine\n(refactored ai-tools.ts)"]
  end

  subgraph Runtime["Dyrected Runtime (Cloud or Self-Hosted)"]
    DB["Collections / Globals / Media / Trash"]
    AUD["Hooks / Workflows / Audit Log"]
    ADM["@dyrected/admin\nSettings → AI & MCP"]
  end

  L -->|"commits code"| GH
  C -->|"commits code"| GH
  GH --> GD --> DEP --> DB

  L -->|"OAuth / token"| GW
  C -->|"OAuth / token"| GW
  C -.->|"self-hosted direct"| CORE
  GW --> CORE --> TOOLS --> DB
  TOOLS --> AUD
  ADM -->|"manages tokens &\nreviews proposals"| CORE
```

- **Why `@dyrected/core` (not `@dyrected/admin`)?** `@dyrected/admin` is a browser UI client. MCP is a server endpoint mounted alongside `/api/openapi.json` and `/api/docs` in `registerRoutes` (`packages/core/src/router.ts`). Because Cloud mounts that same `createDyrectedApp` instance (`dyrected-pro/apps/cloud/src/boot.ts`), putting MCP in core makes it automatically available on:
  - Self-hosted apps: `https://<app-origin>/api/mcp`
  - Cloud (host-based): `https://<slug>.<PROJECT_DOMAIN>/api/mcp`
  - Cloud (path-based): `https://<api-origin>/sites/:siteId/api/mcp`
- **Why a global Cloud gateway too?** Agencies and multi-project users should authorize once at `https://mcp.dyrected.com` via OAuth 2.1 instead of creating and pasting separate keys per project, while single-site builders can connect straight to `https://mcp.dyrected.com/projects/:projectId`.

---

## 4. Part 1 — Core MCP Engine (`@dyrected/core`)

### 4.1 Configuration Contract

Add an opt-in `mcp` section to `DyrectedConfig` in `packages/core/src/types/app-config.ts`:

```ts
export interface DyrectedMCPConfig {
  /** Mounts POST /api/mcp. Defaults to false until explicitly enabled. */
  enabled: boolean;
  /** Route path for the Streamable HTTP endpoint. Defaults to "/api/mcp". */
  path?: string;
  /**
   * Default permission ceilings for tokens created in this project.
   * Individual tokens may narrow these further, never widen them.
   */
  allowedScopes?: MCPScope[];
  /** Collections hidden from MCP discovery, reads, and writes (internal `_` and AI collections are always hidden). */
  excludeCollections?: string[];
  /** Globals hidden from MCP discovery, reads, and writes. */
  excludeGlobals?: string[];
  /** Allow media uploads (from base64 or safe public URL fetch). Defaults to false unless configured. */
  media?: {
    enabled: boolean;
    /** Max upload size in bytes. Defaults to 10 * 1024 * 1024 (10 MB). */
    maxBytes?: number;
    /** Allowed MIME prefixes/types. Defaults to image/* and application/pdf. */
    allowedMimeTypes?: string[];
    /** Allow server-side fetch from HTTPS URLs with SSRF protection. Defaults to true when media.enabled is true. */
    allowUrlFetch?: boolean;
  };
  /** Requests per minute per token. Defaults to 120. */
  rateLimitPerMinute?: number;
  /** Optional custom description appended to MCP server instructions. */
  instructions?: string;
}
```

- **Cloud default:** On Dyrected Cloud, projects may toggle MCP on/off in the dashboard (`Settings → AI & MCP`) even if `mcp` is omitted from `dyrected.config.ts`. Explicit `mcp: { enabled: false }` in deployed code acts as a hard kill-switch that overrides the dashboard toggle.
- **Self-hosted default:** Disabled (`enabled: false`) until explicitly turned on in `dyrected.config.ts`.

### 4.2 Transport & Protocol

- Implement **MCP Streamable HTTP** (JSON-RPC 2.0 over `POST /api/mcp`, returning `application/json` or short-lived SSE when requested by the client).
- **Stateless per request:** No in-memory session registry or sticky-session requirement, so it works reliably across multiple Cloud instances, serverless platforms (Vercel/Netlify), and standard Node deployments.
- Return `405 Method Not Allowed` on `GET /api/mcp` when stateless streaming is not enabled (matching the MCP Streamable HTTP spec for stateless servers).
- Validate `Origin` headers when present on browser-initiated requests and expose `Mcp-Session-Id` / CORS headers cleanly only for approved origins.
- Respect `projectId` tenant resolution on Cloud (`/sites/:siteId/api/mcp` and `<slug>.<PROJECT_DOMAIN>/api/mcp`) and reject mismatched `x-project-id` / `x-site-id` headers using the existing `rejectProjectMismatch` middleware.

### 4.3 Scoped MCP Tokens (`dy_mcp_`)

Extend Dyrected's key model (alongside `dy_pk_` and `dy_sk_` from `project-api-keys-spec.md`):

| Key type | Prefix | Browser-safe | Accepted on `/api/mcp` | Purpose |
| --- | --- | --- | --- | --- |
| Publishable | `dy_pk_` (legacy `sk_live_`) | Yes | **No** (`401`) | Frontend reads and public access-ruled writes |
| Secret | `dy_sk_` | No | **No** (`403`) | CI/deploy, secrets, rollback, plugin management |
| MCP token | `dy_mcp_` | No | **Yes** | Scoped external AI agent access to `/api/mcp` |

**Token record fields** (stored in an internal `mcpTokens` collection in self-hosted `@dyrected/core`, and per-project in `apps/cloud` sharing the same lookup pattern as `apiKeys`):

- `id`, `projectId` (or `siteId` + `workspaceId` on Cloud)
- `name` (required human label, e.g., `"Lovable — Marketing site"`)
- `tokenHash` (unique SHA-256 hash; raw token shown **once** at creation)
- `hint` (prefix + last 4 chars, e.g., `dy_mcp_...9a2f`)
- `userId` (the owning editor/admin account — **every MCP call executes as this user**, or a dedicated service identity bounded by their role, so existing `access` rules and hooks apply unchanged)
- `mode`: `"read"` | `"propose"` | `"draft"` | `"publish"` (preset bundles mapped to `scopes` below)
- `scopes`: `MCPScope[]`
- `collections?`: optional allowlist of collection slugs (empty = all non-excluded)
- `globals?`: optional allowlist of global slugs (empty = all non-excluded)
- `createdBy`, `expiresAt` (optional; presets: 7d, 30d, 90d, 1y, never), `revokedAt`, `lastUsedAt` (throttled to at most once per 5 minutes)

**Permission scopes:**

```ts
export type MCPScope =
  | "schema:read"          // list/inspect collections, globals, blocks, docs resources
  | "content:read"         // query, get, aggregate, search documents and globals
  | "content:propose"      // submit human-in-the-loop propose* mutations (default safe mode)
  | "content:write:draft"  // create/update drafts (or direct write if no workflow exists), upsert
  | "content:publish"      // publish/transition workflow states, trash, restore
  | "media:read"           // list/search media & folders
  | "media:write";         // upload media / import from HTTPS URL
```

**Mode presets (for human-readable UI):**

| Preset | Scopes |
| --- | --- |
| **Read only** | `schema:read`, `content:read`, `media:read` |
| **Propose changes (review in admin)** | `schema:read`, `content:read`, `media:read`, `content:propose` |
| **Edit drafts** | `schema:read`, `content:read`, `media:read`, `content:propose`, `content:write:draft`, `media:write` |
| **Edit & publish** | All of the above + `content:publish` |

- Tokens are accepted **only** via `Authorization: Bearer dy_mcp_...` (never query strings).
- Effective permission for any call is always the **intersection** of:
  1. `config.mcp.allowedScopes` (and exclusion lists)
  2. Token `scopes` (and collection/global allowlists)
  3. Collection/global `access` rules evaluated for `token.userId`
- Tokens cannot create/revoke other tokens, read project secrets, or deploy schemas.

### 4.4 Shared Tool Layer (Refactoring `ai-tools.ts`)

Extract the core tool execution handlers from `packages/core/src/services/ai-tools.ts` into a neutral module (e.g., `packages/core/src/services/agent-tools.ts`) that has **no** Vercel `ai` SDK dependency. Both:
- `createDyrectedAITools` (in-admin AI assistant)
- `createDyrectedMCPServer` (external MCP endpoint)

become thin adapters over the same handlers.

### 4.5 Tool Catalog

#### Discovery & Read (existing handlers, reused)
| Tool | Scope | Notes |
| --- | --- | --- |
| `list_collections` | `schema:read` | Filters excluded, `_`-prefixed, and AI-internal collections |
| `get_collection_schema` | `schema:read` | Includes fields, blocks/variants, labels, descriptions, workflow states, `useAsTitle` |
| `list_globals` | `schema:read` | Filters excluded globals |
| `get_global_schema` | `schema:read` | Includes fields, blocks/variants, labels, descriptions |
| `query_collection` | `content:read` | Supports `where`, `sort`, `limit`, `page`, `depth`; caps `limit <= 100`; PII-sanitized |
| `get_document` | `content:read` | Reads by `id` (or `slug` convenience lookup when field exists); respects `access` |
| `aggregate_collection` | `content:read` | Reuses `findForbiddenAggregateFields` guard |
| `search_content` | `content:read` | Reuses RAG/search service |

#### Proposal Mode (existing handlers, reused — preserves review workflow)
| Tool | Scope | Notes |
| --- | --- | --- |
| `propose_create_document` | `content:propose` | Creates pending `AIAction` proposal for human approval in Admin |
| `propose_update_document` | `content:propose` | Includes diff against current document |
| `propose_delete_document` | `content:propose` | Proposes moving to Trash (never hard delete) |
| `propose_restore_document` | `content:propose` | Proposes restoring from Trash |
| `propose_update_global` | `content:propose` | Creates pending proposal for a global |

#### Direct Write Mode (new — lets agents finish edits end to end)
| Tool | Scope | Notes |
| --- | --- | --- |
| `validate_document` | `content:read` | Dry-run validator for create/update payload (no DB write); returns exact field/block errors |
| `create_document` | `content:write:draft` | When collection has a workflow, saves in the initial draft state unless `publish: true` **and** token holds `content:publish` |
| `update_document` | `content:write:draft` | Partial patch (merges safely rather than wiping omitted fields); validates affected fields & nested blocks |
| `upsert_document` | `content:write:draft` | Idempotent write matched by `matchField` (e.g., `slug` or unique field) — critical for initial seeding without duplicates |
| `update_global` | `content:write:draft` | Partial patch on a global; validates fields & nested blocks |
| `publish_document` | `content:publish` | Transitions a document via the collection's workflow engine (never bypasses workflow rules) |
| `trash_document` | `content:publish` | Moves document to Trash via `trash.ts` (never hard deletes) |
| `restore_document` | `content:publish` | Restores document from Trash, gated by `restore` access |

#### Media Tools (new — unblocks image-bearing pages)
| Tool | Scope | Notes |
| --- | --- | --- |
| `list_media` | `media:read` | Filter by folder, mimeType, search query; returns ID, URL, alt, dimensions |
| `list_media_folders` | `media:read` | Lists folder hierarchy |
| `upload_media_from_url` | `media:write` | Server-side HTTPS fetch with SSRF protection (blocks loopback, link-local, RFC1918/private CIDRs, non-HTTPS, > maxBytes, invalid MIME, redirect re-check) |
| `upload_media_base64` | `media:write` | Direct small asset upload (subject to `maxBytes` and MIME allowlist) |

> **Why `upsert_document` matters:** When an AI builder converts an existing site and retries after a transient error, `create_document` creates duplicates. `upsert_document` matching on `slug` (or a unique field) makes seeding safely idempotent.

### 4.6 MCP Resources

Expose live read-only context via `resources/list` and `resources/read` (gated by `schema:read`):

| URI | Content |
| --- | --- |
| `dyrected://schema` | Complete active schema summary (collections, globals, blocks, variants, workflows, icons) |
| `dyrected://schema/collections/{slug}` | Full JSON schema + human labels/descriptions for one collection |
| `dyrected://schema/globals/{slug}` | Full JSON schema + human labels/descriptions for one global |
| `dyrected://openapi` | Generated OpenAPI spec from `generateOpenApi` |
| `dyrected://instructions` | Project-specific editing rules (what workflows are active, which fields are required, reminder to use HTML for rich text and valid `blockType` values) |
| `dyrected://docs/index` | Curated concise guide (Cloud or self-hosted `llms-*.txt` summary bundled from `@dyrected/knowledge`) |

### 4.7 Strict Validation, Audit Attribution & Actionable Errors

- **Strict write validation:** Validate **top-level fields AND nested fields** inside `blocks`, `array`, `group`, and `tabs` (required checks, types, select/radio options, valid `blockType` slugs, valid relationship IDs, URL/email format, `maxLength`, and safe HTML checks on `richText` — rejecting Markdown-only raw blobs only with a helpful warning or preserving safe HTML). Note: share the block-validation fix tracked in [admin-filters-and-lists-spec.md](./admin-filters-and-lists-spec.md) issue #4 rather than writing a second validator.
- **Return field-level errors** as structured JSON (`{ path: "layout.1.heading", code: "REQUIRED", message: "..." }`) so agents can self-correct in one turn.
- **Partial update safety:** `update_document` and `update_global` merge patched fields onto the existing document rather than replacing omitted fields with `null`.
- **Audit history attribution:** Pass `{ source: "mcp", tokenId, tokenName, clientName }` into the mutation context so audit history records *which* agent/token made the change (e.g., `"Updated via MCP: Lovable"`).
- **Workflow safety:** If a collection has a workflow enabled, `create_document` and `update_document` operate on draft/working state and never overwrite published snapshots unless `publish_document` is called with `content:publish` scope.
- **Actionable errors** (every error names the setting or command that fixes it):
  - `MCP_DISABLED` — names `mcp.enabled: true` in `dyrected.config.ts` (or **Settings → AI & MCP** on Cloud).
  - `INVALID_MCP_TOKEN` — names **Settings → AI & MCP → Create token** to issue a `dy_mcp_` token.
  - `PUBLISHABLE_KEY_NOT_ALLOWED` — explains `dy_pk_` keys are browser-safe and cannot access `/api/mcp`; points to **Settings → AI & MCP**.
  - `SECRET_KEY_NOT_ALLOWED` — explains `dy_sk_` keys are for `npx dyrected deploy` and CI; points to **Settings → AI & MCP** for a scoped `dy_mcp_` token.
  - `MCP_SCOPE_REQUIRED` — names the exact missing scope (e.g., `content:write:draft`) and the token preset to enable.
  - `MCP_COLLECTION_FORBIDDEN` — names the collection slug and points to the token allowlist or `mcp.excludeCollections`.

---

## 5. Part 2 — Admin UI (`@dyrected/admin`) & Cloud Dashboard (`apps/dashboard`)

Keep `@dyrected/admin` thin — it manages configuration and visibility; it never runs the MCP server.

### 5.1 New Page: **Settings → AI & MCP**

Present in both `@dyrected/admin` (self-hosted & embedded) and `apps/dashboard` (Cloud):

1. **Status & Endpoint card**
   - Status badge (Enabled / Disabled; on Cloud, toggleable unless `mcp.enabled: false` is forced in code).
   - Copyable MCP URL (`/api/mcp` on self-hosted; `https://mcp.dyrected.com/projects/:projectId` and project-host `/api/mcp` on Cloud).
2. **Connect your AI tool**
   - Ready-to-copy snippets (tabs: **Lovable / Bolt / v0**, **Claude**, **Cursor**, **Generic HTTP**).
   - On Cloud, highlights **OAuth connect** (`mcp.dyrected.com`) first and manual token second.
3. **Access tokens table**
   - Create token dialog: name, preset mode (*Read only / Propose changes / Edit drafts / Edit & publish*), optional collection/global allowlist, expiry.
   - One-time secret reveal with copy button and clear warning that it will not be shown again.
   - Columns: Name, Mode/Scopes, Hint (`dy_mcp_...`), Created by, Last used, Expires, Actions (Revoke immediately).
4. **Connected OAuth apps** (Cloud dashboard only)
   - Lists active OAuth grants with client name, granted projects, scopes, last used, and one-click Revoke.
5. **Pending proposals shortcut**
   - Links straight to the existing AI proposal review queue whenever `propose*` actions are awaiting approval.

### 5.2 White-labeling & UX

- Honor `admin.features` so agencies can hide AI/MCP settings from client Editor accounts (visible to Owner/Admin/Developer roles only by default).
- Follow existing admin UI patterns (table/dialog/passive status) and check desktop (`1280×900`) and mobile (`390×844`) layouts.

---

## 6. Part 3 — Global Cloud MCP Gateway (`mcp.dyrected.com`)

A thin stateless Hono service in `dyrected-pro/apps/cloud` (or sibling deployable entry) that gives Cloud users a **single connector URL** with browser-based OAuth — no pasting keys into chat.

### 6.1 Two URL Shapes

| URL | Use case |
| --- | --- |
| `https://mcp.dyrected.com/projects/:projectId` | Single-site builders (Lovable, Bolt, v0, Cursor) — zero ambiguity about which project is being edited |
| `https://mcp.dyrected.com` | Multi-project operators (Claude Desktop / agency workspaces) — adds `list_projects` and requires `projectId` (or remembers the authorized single project when only one is granted) |

### 6.2 OAuth 2.1 Flow

- Implement OAuth 2.1 Authorization Code + **PKCE (S256 required)** and `/.well-known/oauth-authorization-server` + `/.well-known/oauth-protected-resource` metadata (required by modern MCP clients).
- Support **Dynamic Client Registration (RFC 7591)** and **Client ID Metadata Documents (CIMD)** where clients provide one, with rate limiting and allowlisted redirect schemes (`https://` and loopback `http://127.0.0.1` / `localhost` for desktop tools).
- **Consent screen** (hosted on `app.dyrected.com/oauth/mcp`):
  - Shows requesting client name and redirect origin.
  - Lets the user select **which project(s)** (within workspaces where they have edit/admin access) and **which permission mode** (*Read only / Propose / Edit drafts / Edit & publish*).
  - Stores hashed access tokens (short-lived, e.g., 1 hour) and rotating refresh tokens (30 days, revocable instantly).
- **Dispatch:** On every tool/resource request, the gateway verifies the OAuth token, resolves the target project's schema + workspace DB context, and forwards directly to the **exact same `@dyrected/core` MCP handler** (zero duplicate tool logic).

---

## 7. Part 4 — Git Auto-Deploy (`dyrected-pro/apps/cloud` + GitHub)

This completes the zero-terminal loop for Lovable, Bolt, and v0 users while preserving `POST /cloud/workspaces/sites/:siteId/deployments` as the **only** deploy path.

### 7.1 Security Boundary (Non-Negotiable)

Bundling `dyrected.config.ts` imports and executes user TypeScript/JavaScript. **Never** run `dyrected bundle` inside the main `apps/cloud` API process or with platform secrets in env.

Two stages, both strictly isolated:

#### Stage A (Ship first — zero untrusted execution on Dyrected infra)
**1-Click GitHub Action Setup** inside Cloud Dashboard (**Settings → Deployments → Connect GitHub**):
- Generates a ready-to-commit `.github/workflows/dyrected-deploy.yml` (and optional PR creation once the GitHub App is installed):
  - Triggers on `push` to the chosen production branch when `dyrected.config.ts` (or configured paths) changes.
  - Runs `npx dyrected deploy` with `DYRECTED_URL`, `DYRECTED_PROJECT_ID`, and `DYRECTED_SECRET_KEY` (stored as GitHub repo secrets).
  - Fails loudly in GitHub Checks if compatibility checks fail or `422 PLUGIN_CONFLICT` occurs.
- Zero terminal required for anyone using Lovable/Bolt/v0's built-in GitHub sync + GitHub's web UI.

#### Stage B (Full zero-config experience)
**Dyrected Cloud GitHub App + Ephemeral Build Runner:**
- User clicks **Connect GitHub** in `app.dyrected.com`, installs the Dyrected GitHub App on the repo, picks:
  - Repository (`owner/repo`)
  - Production branch (default: repo's default branch)
  - Project root / config path (default: auto-detected `dyrected.config.ts` or `src/dyrected.config.ts`, supports monorepos)
  - Optional custom components entry path
- On `push` webhook (signature-verified via `X-Hub-Signature-256`, deduplicated by `deliveryId` + commit SHA):
  1. Ignore non-production branches and PRs (matching `previewBuild()` safety in `packages/cli/src/commands/deploy.ts`).
  2. Ignore commits that do not touch the config path, files imported under the project root, or dependency manifests (`package.json` / lockfile) — configurable "always deploy on branch push" toggle if needed.
  3. Enqueue a job in Redis/BullMQ for an **isolated ephemeral build container** (no network access after install, no platform secrets, strict CPU/memory/time cap, e.g., 2 min max, read-only shallow clone).
  4. Build the bundle with `dyrected bundle`, verify compatibility findings, and call the exact existing deployment pipeline (`ensureSchemaRecord` + `pluginService.activate()`).
  5. Post a **GitHub Check Run** on the commit with either:
     - `success`: deployed version, function count, summary of added/changed collections/globals, link to Dashboard Deployments.
     - `failure`: exact compatibility findings or `422 PLUGIN_CONFLICT` message and fix instructions.
  6. Store `commitSha`, `commitMessage`, `branch`, `source: "github"`, and build log on the deployment record so the dashboard **Deployments** list shows which commit is live and allows one-click rollback.

### 7.2 Data Model (`apps/cloud`)

Add a `projectGitConnections` internal collection (one active connection per project in v1):
- `siteId`, `workspaceId`, `installationId`, `repoFullName`, `repoId`, `branch`, `rootDir`, `configPath`, `componentsPath?`, `enabled`, `lastCommitSha`, `lastStatus`, `lastError`, `connectedBy`, `createdAt`, `updatedAt`.

Extend `deployments` with optional metadata:
- `source`: `"cli"` | `"github"` | `"github-action"`
- `commitSha?`, `commitUrl?`, `branch?`, `buildLogId?`

---

## 8. Part 5 — Homepage, Zero-Terminal Prompt & Tooling

### 8.1 `www.dyrected.com` Homepage (`dyrected-pro/apps/www`)

Update `StartCommand.tsx` and `home.ts` to offer **three** clear paths:

| Tab | Audience | Action |
| --- | --- | --- |
| **AI builder** *(default or first)* | Lovable, Bolt, v0, Replit | Primary **Copy setup prompt** button (uses `SETUP_PROMPT_BUILDER`), short note: *"Paste into Lovable, Bolt or v0. No terminal needed."* + quiet link to `/guide` |
| **AI agent** | Claude Code, Cursor, Windsurf | `npx skills add dyrected/agent-skills@dyrected` + example `/dyrected` request + note about MCP |
| **Terminal** | Manual setup | `npx dyrected init` |

Also update `/guide` (`SetupGuide.tsx`):
- Add a **"Builder can't open links? Copy full guide"** secondary button pointing to the full builder guide.
- Show the complete 3-step zero-terminal journey: **1. Paste prompt → 2. Connect GitHub auto-deploy → 3. Connect MCP (or edit in Admin)**.

### 8.2 `@dyrected/knowledge`

- Add `SETUP_PROMPT_BUILDER` (and `setup-guide-builder.md`) with **no** `npx skills add` and **no** `npx dyrected init` shell requirements.
  - Instructs the builder to install `@dyrected/react` / `@dyrected/sdk` via its built-in package tool, preserve the existing design, wait for plain-language approval before writing code, write `dyrected.config.ts` (declarative Cloud-compatible config), wire reads & live preview, and direct the user to **Git auto-deploy** + **MCP** (never asking for `DYRECTED_SECRET_KEY` in chat!).
- Keep `SETUP_PROMPT_CLOUD` and `SETUP_PROMPT_SELF_HOSTED` for CLI-capable coding agents.
- Add skill reference under `packages/knowledge/src/skill/references/mcp.md` covering when to use Skill vs Prompt vs MCP, enabling `/api/mcp`, scoped tokens, and verification steps.
- Regenerate `apps/docs/public/llms.txt`, `llms-full.txt`, and `setup-guide-*.md`.

### 8.3 `dyrected doctor` (`packages/cli`)

Add diagnostic checks (with `--json` support):
- **MCP config check:** warns if `mcp.enabled: true` is set with `media.allowUrlFetch: true` on non-HTTPS or overly broad `allowedScopes` (`content:publish` globally).
- **MCP token hygiene:** flags any `dy_mcp_` value found under a public prefix (`NEXT_PUBLIC_`, `NUXT_PUBLIC_`, `VITE_`) as an **error** naming the variable to remove.
- **Git/deploy readiness:** reminds Cloud projects without a `build`/CI deploy script that `dyrected deploy` or Git auto-deploy is required when `dyrected.config.ts` changes.

---

## 9. Documentation Plan (`apps/docs`)

Follow `apps/docs/DOCS_PHILOSOPHY.md` and use the `/api-doc-hitl` skill when authoring docs.

### New pages
- `apps/docs/content/docs/guides/ai-and-coding-agents/ai-app-builders.mdx` — Full zero-terminal flow for Lovable, Bolt, v0, and Replit (Prompt → Git auto-deploy → MCP).
- `apps/docs/content/docs/guides/ai-and-coding-agents/mcp-server.mdx` — What MCP enables, Cloud (`mcp.dyrected.com` OAuth) vs self-hosted (`/api/mcp` tokens), permission modes, human-review proposal mode vs direct draft editing, audit attribution, and copy-paste setup snippets.
- `apps/docs/content/docs/deployment-and-operations/cloud/git-auto-deploy.mdx` — Connecting GitHub, branch safety, Check Runs, handling `422 PLUGIN_CONFLICT`, rollback, and GitHub Action alternative.
- `apps/docs/content/docs/reference/mcp-tools.mdx` — Exact reference for every tool, resource URI, scope, validation error code, and rate limit.

### Updated pages
- `guides/ai-and-coding-agents/meta.json` and `deployment-and-operations/cloud/meta.json`
- `guides/ai-and-coding-agents/set-up-in-four-steps.mdx` (show AI builder / Coding agent / Manual clearly)
- `guides/ai-and-coding-agents/setting-up-your-cloud-site.mdx` (replace manual export workaround with Git auto-deploy + MCP)
- `guides/ai-and-coding-agents/add-dyrected-skill-to-your-agent.mdx` (short comparison table: **Skill** vs **Prompt** vs **MCP**)
- `guides/ai-and-coding-agents/using-the-dyrected-prompt.mdx` (link to `ai-app-builders.mdx` and MCP)
- `deployment-and-operations/cloud/api-keys.mdx` (document `dy_mcp_` alongside `dy_pk_` and `dy_sk_`)
- `editor-experience/ai-assistant.mdx` (cross-link in-admin assistant vs external MCP)
- `self-hosting/overview.mdx` (how self-hosted apps enable and secure `/api/mcp`)

---

## 10. Security, Limits & Telemetry

| Threat / Risk | Mitigation |
| --- | --- |
| Token leaked in browser bundle | `dy_mcp_` rejected via `?apiKey=`; `doctor` flags public env prefixes; tokens shown once, SHA-256 hashed at rest |
| Over-privileged agent deletes live data | No hard-delete tool; `trash_document` moves to Trash; `publish_document` requires explicit `content:publish` scope |
| Agent corrupts nested blocks or rich text | Strict recursive validation (fields, blocks, variants, required, options) before DB write; returns field-level errors |
| SSRF via `upload_media_from_url` | HTTPS only, block private/loopback/link-local/metadata IPs (including after DNS resolution and every redirect), size & MIME caps |
| Untrusted code during Git auto-deploy | Stage A uses user's GitHub Actions; Stage B uses ephemeral isolated container with no platform secrets and strict CPU/memory/time limits |
| Cloud isolate constraints | Core MCP handler is stateless HTTP (no long-lived SSE sockets); all custom hooks run through the existing Cloud isolate sandbox |
| Abuse / runaway agent loops | Per-token rate limit (`rateLimitPerMinute`, default 120), `query_collection` `limit <= 100`, payload size caps |
| Visibility into agent edits | Every write tags audit history with `{ source: "mcp", tokenId, tokenName, clientName }` |

**Telemetry events (PostHog, non-PII):** `mcp_token_created`, `mcp_token_revoked`, `mcp_oauth_connected`, `mcp_tool_called` (`tool`, `mode`, `outcome`, `durationMs` — never payloads or content), `git_auto_deploy_connected`, `git_auto_deploy_triggered`, `git_auto_deploy_succeeded`, `git_auto_deploy_failed`, `home_start_command_copied` (already exists — add `option: "ai builder"`).

---

## 11. Phased Rollout

Each phase ships independently and delivers value on its own:

### Phase 1 — Zero-Terminal Entry & Prompt Cleanup (Fast Win)
- Add `SETUP_PROMPT_BUILDER` + `setup-guide-builder.md` in `@dyrected/knowledge`.
- Add **AI builder** tab to `StartCommand.tsx` on `www.dyrected.com` and "Copy full guide" button on `/guide`.
- Ship Stage A **1-click GitHub Action workflow** snippet on Cloud Dashboard Deployments page.
- **Exit criteria:** A Lovable/Bolt user can start from `www.dyrected.com` without seeing `npx skills add` and auto-deploy `dyrected.config.ts` via GitHub without opening a terminal.

### Phase 2 — Core MCP Engine (`@dyrected/core`) + Admin UI (`@dyrected/admin`)
- Refactor `ai-tools.ts` into shared neutral tool handlers.
- Add `dy_mcp_` scoped tokens, strict recursive write validation (aligned with `admin-filters-and-lists-spec.md`), direct draft/upsert/publish/trash/restore/media tools, MCP resources, audit attribution, and stateless Streamable HTTP `/api/mcp`.
- Build **Settings → AI & MCP** UI in `@dyrected/admin`.
- Add `dyrected doctor` checks, skill reference, and docs.
- **Exit criteria:** Both a self-hosted app and a Cloud project expose `/api/mcp`; an external MCP client (Cursor/Claude Code) can inspect schema, propose an edit, upsert/update a draft, upload an image, and see the change attributed in Audit History.

### Phase 3 — Global Cloud MCP Gateway (`mcp.dyrected.com`)
- Implement OAuth 2.1 + PKCE + Dynamic Client Registration / CIMD + consent screen on `app.dyrected.com/oauth/mcp`.
- Deploy `https://mcp.dyrected.com` (and `/projects/:projectId`) forwarding to the `@dyrected/core` MCP handler.
- Add OAuth grant management to `apps/dashboard`.
- **Exit criteria:** A user connects Claude or an OAuth-capable AI builder with zero manual key copying, chooses a project + mode, and edits content end to end.

### Phase 4 — Cloud GitHub App Auto-Deploy
- Register the Dyrected Cloud GitHub App, webhook handler, `projectGitConnections` collection, isolated ephemeral build runner, and GitHub Check Run reporting.
- Wire into existing `deployments` + `pluginService.activate()` flow and dashboard UI.
- **Exit criteria:** Pushing a `dyrected.config.ts` change from Lovable/Bolt/v0 to GitHub automatically bundles, checks compatibility, activates the deployment (or posts an actionable Check Run failure), and records the commit in Deployments.

---

## 12. Acceptance Criteria & Verification

- [ ] **Homepage & prompt:** `www.dyrected.com` displays an **AI builder** tab with a copyable no-terminal prompt; `/guide` offers a "Copy full guide" fallback.
- [ ] **Core MCP parity:** `/api/mcp` behaves identically on self-hosted Node (SQLite/Postgres) and Dyrected Cloud (tested in Cloud sandbox/per-request config, not only static config).
- [ ] **Access & scopes:** `dy_pk_` gets `401`, `dy_sk_` gets `403`, and every MCP call respects the intersection of `mcp.allowedScopes`, token scopes/allowlists, and collection/global `access` rules.
- [ ] **Proposal + direct modes coexist:** `propose*` tools create reviewable admin proposals without mutating documents; `update_document` / `upsert_document` / `update_global` save drafts (or update directly when no workflow is configured) without creating duplicates on retry.
- [ ] **Safety:** No hard-delete tool exists; `trash_document` uses Trash; invalid nested block fields return structured field-level errors and write nothing; `upload_media_from_url` blocks SSRF targets; audit logs record token/client identity.
- [ ] **Admin UI:** `Settings → AI & MCP` passes `vitest run`, `tsc --noEmit`, and visual inspection of real screenshots at `1280×900` and `390×844` (including token creation modal and one-time reveal).
- [ ] **Cloud OAuth gateway:** PKCE S256 required, project/mode consent enforced, token revocation stops subsequent calls immediately.
- [ ] **Git auto-deploy:** Non-production branch pushes never modify the live project; `422 PLUGIN_CONFLICT` leaves live pointers untouched and reports clearly on GitHub Check Run; rollback works from Dashboard.
- [ ] **Completeness:** All docs pages in Section 9, `packages/knowledge/src/skill/references/mcp.md`, regenerated `llms*.txt`, and `dyrected doctor` checks ship before marking done.

---

## 13. Open Decisions

Confirm these before starting Phase 2:

1. **Cloud default for MCP:** Should newly created Cloud projects have MCP **enabled** by default (no tokens until user creates one or authorizes OAuth — zero open access), or **disabled** until toggled on in **Settings → AI & MCP**? *(Recommendation: enabled with zero active tokens on Cloud so OAuth/token creation works in one step; explicit opt-in `enabled: false` default on self-hosted.)*
2. **Homepage tab order:** Should **AI builder** be the *first/default* tab on `www.dyrected.com`, or sit between **Terminal** and **AI agent**? *(Depends on whether current traffic is mostly devs or Lovable/Bolt/v0 builders.)*
3. **Token user identity:** Should `dy_mcp_` tokens always act as the **human user who created them** (simpler, automatically tracks their role changes/removal), or support an optional dedicated "MCP service editor" role? *(Recommendation: act as the creating user in v1, and invalidate/warn when that member leaves the project.)*
4. **Git auto-deploy Phase 4 runner:** Use a dedicated Fly/ECS/Coolify ephemeral container runner, or start with a locked-down GitHub Actions runner before operating our own build infra? *(Recommendation: ship Stage A GitHub Action in Phase 1 immediately so users aren't blocked while choosing the Stage B runner.)*
