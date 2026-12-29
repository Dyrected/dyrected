# MCP Server, Git Auto-Deploy & Zero-Terminal AI Builder Spec

**Status:** Proposed (rev 2 — updated after code review)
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
   - Dyrected has an in-admin AI tool layer in `@dyrected/core/src/services/ai-tools.ts`, **but it cannot be safely reused as-is**: a code review found access leaks on reads, direct DB writes that bypass `CollectionService`/`GlobalService` on proposal approval, permanent deletes when trash is off (see **Section 3 — Pre-MCP Safety Fixes**).

---

## 2. Goals & Non-Goals

### Goals

- **Fix existing AI tool & proposal safety bugs first** as a standalone prerequisite PR before exposing any tool to external MCP clients.
- **Zero-terminal onboarding** for Lovable, Bolt, v0, and Replit users: start from a prompt on `www.dyrected.com`, deploy schema changes automatically from GitHub, and (once MCP ships) manage content through MCP.
- **One MCP engine in `@dyrected/core`** (not in `@dyrected/admin` and not duplicated in Cloud) so both **self-hosted** and **Cloud** apps expose the same schema-aware tools, access rules, hooks, workflows, validation, and audit logs.
- **Global Cloud OAuth gateway (`mcp.dyrected.com`)** wrapping the core MCP engine so Cloud users connect once via OAuth 2.1 instead of copying tokens for every project.
- **Preserve both editing workflows:**
  - Safe **human-in-the-loop proposal mode** (`propose*` edits reviewed in a real Admin review queue).
  - Opt-in **direct edit mode** (strictly draft-only on workflow collections for `content:write:draft`; live writes require explicit `content:publish`).
- **Keep one deploy path:** Git auto-deploy feeds directly into `POST /cloud/workspaces/sites/:siteId/deployments` and `pluginService.activate()`.
- **Full repository completeness:** docs, skill reference, `dyrected doctor` checks, Cloud isolate/runtime tests, and actionable error messages.

### Non-Goals

- **No URL-to-`dyrected.config.ts` scraper.** Rendered HTML cannot reveal framework boundaries, dynamic routes, interactive state, or component structure; the setup prompt running inside the builder that owns the repo is strictly better.
- **No schema/code mutations through MCP.** Schema, hooks, access rules, and frontend layout stay in Git (`dyrected.config.ts`) and deploy through the single deployment path.
- **No hard deletes through MCP or AI proposals.** Agents may move records to Trash (`trashDocument`) and restore them (`restoreDocument`), never permanently purge them.
- **No browser-safe publishable keys (`dy_pk_`) for MCP writes.**
- **No automatic deploys from preview/PR branches** onto a project's live Cloud deployment.

---

## 3. Prerequisite Phase 0 — Fix Existing AI Tools & Proposal Flow

> **Blocking prerequisite:** Do **not** start MCP (Phase 2) until the defects below are reproduced with tests and fixed in a standalone PR. These issues already affect the in-admin AI assistant today; MCP would expose them to external agents.

### 3.1 Verified Defects in Current Code

1. **Proposal execution bypasses `CollectionService` and `GlobalService`** (`packages/core/src/controllers/ai.controller.ts:497-546`):
   - `createDocument`, `updateDocument`, `deleteDocument`, and `updateGlobal` call `db.create`, `db.update`, `db.delete`, and `db.updateGlobal` directly.
   - No collection/global hooks run, no workflow transitions or block validations run, and no document history is written via `AuditService`.
   - At `ai.controller.ts:522`, when a collection has trash disabled (or `proposedData.permanent` is set), approving a `deleteDocument` proposal **permanently deletes** the record — violating the no-hard-deletes invariant.
2. **Read tools leak data across access boundaries:**
   - `getGlobalSchema` (`packages/core/src/services/ai-tools.ts:207`) calls `db.getGlobal({ slug })` with **no access check** and returns raw saved values.
   - `searchContent` (`packages/core/src/services/rag/rag.service.ts:352`) checks `isAccessAllowed(...)`, which treats a row-level `where` object as `"allow everything"`, ignoring the row filter when loading chunks.
   - Search indexing (`rag.service.ts:112`) strips credentials and personal data with `sanitizeDocForAI` but does not apply field-level read rules, so a restricted field's text can be returned in a search result.
   - `queryCollection` (`packages/core/src/services/ai-tools.ts:256`) queries `db` directly instead of going through `CollectionService`, so field-level read rules and read hooks never run.
3. **Approval can overwrite newer work** (`ai.controller.ts`, `executeAction`): the proposed data is written without checking whether the record changed since `beforeSnapshot` was taken. The 30-minute expiry limits the damage today but does not prevent it.

### 3.2 Required Fixes

- Add reproduction tests for defects #1, #2 and #3 before changing implementation.
- Route all AI reads and writes (in-admin assistant and proposal execution) through **`CollectionService`** and **`GlobalService`** — never direct `db.*` calls — so hooks, field-level read/write rules, row-level `where` filters, workflows, validation, and `AuditService` always run.
- In `executeAction`:
  - Reject `permanent: true` on AI/MCP proposals unconditionally.
  - If trash is disabled on a collection, refuse `proposeDeleteDocument` / `deleteDocument` (return a clear error naming `trash: { enabled: true }`) rather than calling `db.delete`.
- In `getGlobalSchema`: check `global.access?.read` before returning `data` (return schema-only metadata if read is denied, or omit `data` and set `dataHidden: true`), and run field-level read rules + read hooks via `GlobalService`.
- In `searchContent` (`rag.service.ts`): use `resolveAccess(...)` instead of `isAccessAllowed(...)`; if a collection returns a row-level `where` filter, either restrict candidate chunks to matching authorized document IDs or skip that collection in vector search (never leak unauthorized chunks).
- Keep field-level restricted text out of search results. Read rules depend on who is asking and the index is shared, so either leave fields with a field-level read rule out of the index, or check each result against the caller before returning its text. Reindex existing projects after the change.
- Before executing a proposal, compare the live record or global with `beforeSnapshot`. If it changed, mark the proposal `failed`, write nothing, and ask for a new proposal.

---

## 4. Architecture Overview

Two clean planes, zero duplication:

```mermaid
flowchart LR
  subgraph Builders["AI Builders & Coding Agents"]
    L["Lovable / Bolt / v0"]
    C["Claude / Cursor / Windsurf"]
  end

  subgraph CodePlane["Code & Schema Plane (Git)"]
    GH["GitHub Repo\n(dyrected.config.ts)"]
    GD["Git Auto-Deploy\n(GitHub Action / Build Runner)"]
    DEP["POST /deployments\n(pluginService.activate)"]
  end

  subgraph ContentPlane["Content Plane (MCP)"]
    GW["Cloud MCP Gateway\n(mcp.dyrected.com + OAuth 2.1)"]
    CORE["@dyrected/core\nPOST /api/mcp\n(Streamable HTTP)"]
    SVC["CollectionService / GlobalService\n(access, hooks, workflows, audit)"]
  end

  subgraph Runtime["Dyrected Runtime (Cloud or Self-Hosted)"]
    DB["Collections / Globals / Media / Trash"]
    AUD["__audit / AI Proposals Queue"]
    ADM["@dyrected/admin\nSettings → AI & MCP"]
  end

  L -->|"commits code"| GH
  C -->|"commits code"| GH
  GH --> GD --> DEP --> DB

  L -->|"OAuth 2.1"| GW
  C -->|"OAuth 2.1 / dy_mcp_"| GW
  C -.->|"self-hosted direct"| CORE
  GW --> CORE --> SVC --> DB
  SVC --> AUD
  ADM -->|"manages tokens &\nreviews proposals"| CORE
```

- **Why `@dyrected/core` (not `@dyrected/admin`)?** `@dyrected/admin` is a browser UI client. MCP is a server endpoint mounted alongside `/api/openapi.json` and `/api/docs` in `registerRoutes` (`packages/core/src/router.ts`). Because Cloud mounts that same `createDyrectedApp` instance (`dyrected-pro/apps/cloud/src/boot.ts`), putting MCP in core makes it automatically available on:
  - Self-hosted apps: `https://<app-origin>/api/mcp`
  - Cloud (host-based): `https://<slug>.<PROJECT_DOMAIN>/api/mcp`
  - Cloud (path-based): `https://<api-origin>/sites/:siteId/api/mcp`
- **Why a global Cloud gateway too?** Agencies and multi-project users authorize once at `https://mcp.dyrected.com` via OAuth 2.1 instead of creating and pasting separate keys per project. AI app builders may also require OAuth 2.1 for custom remote MCP connectors. This is **not yet verified** (see Section 14).

---

## 5. Part 1 — Core MCP Engine (`@dyrected/core`)

### 5.1 Configuration Contract & Cloud Propagation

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
  /** Default TTL in seconds for MCP-created proposals. Defaults to 7 * 24 * 60 * 60 (7 days). */
  proposalTtlSeconds?: number;
  /** Optional custom description appended to MCP server instructions. */
  instructions?: string;
}
```

- **Default (both Cloud and self-hosted):** **`enabled: false`**. Turning it on on Cloud is one click in **Settings → AI & MCP** (at least until Phase 0 fixes and Cloud middleware wiring are proven in production).
- **Cloud `onSchemaFetch` fix (required):** In `dyrected-pro/apps/cloud/src/config.ts:1101`, `onSchemaFetch` currently returns only `{ collections, globals, accessPolicies, admin, adminAuth }` — **it drops `mcp`**. Update `onSchemaFetch` to forward `dynamicConfig.mcp` (and merge it with the project's dashboard toggle so that an explicit `mcp: { enabled: false }` in deployed code acts as a hard kill-switch overriding the dashboard toggle, and `excludeCollections`, `excludeGlobals`, `allowedScopes`, and `media` are always preserved).

### 5.2 Transport & Cloud Middleware Auth Fix

- Implement **MCP Streamable HTTP** (JSON-RPC 2.0 over `POST /api/mcp`, returning `application/json` or short-lived SSE when requested by the client).
- **Stateless per request:** No in-memory session registry or sticky-session requirement, so it works reliably across multiple Cloud instances, serverless platforms (Vercel/Netlify), and standard Node deployments.
- Return `405 Method Not Allowed` on `GET /api/mcp` when stateless streaming is not enabled.
- Validate `Origin` headers when present on browser-initiated requests.
- **Cloud middleware fix (required):** In `dyrected-pro/apps/cloud/src/boot.ts:160`, every `POST/PUT/PATCH/DELETE` under `/sites/:siteId/api/*` (and `/api/*` via `resolveSite()`) currently rejects requests without `x-api-key` with `401`. Update Cloud routing/middleware so requests targeting `/api/mcp` or `/sites/:siteId/api/mcp`:
  - Authenticate via `Authorization: Bearer dy_mcp_...` (or validated gateway-signed internal context from `mcp.dyrected.com`) **without requiring `x-api-key`**.
  - Still reject `x-api-key`-only calls carrying `dy_pk_` (`401 PUBLISHABLE_KEY_NOT_ALLOWED`) or `dy_sk_` (`403 SECRET_KEY_NOT_ALLOWED`).
  - Still enforce `rejectProjectMismatch` and `enforceApiRateLimit`.
  - Keep `deliveryCache` bypassed for `/api/mcp`.

### 5.3 Scoped MCP Tokens (`dy_mcp_`) & Cloud User Identity

Extend Dyrected's key model (alongside `dy_pk_` and `dy_sk_` from `project-api-keys-spec.md`):

| Key type | Prefix | Browser-safe | Accepted on `/api/mcp` | Purpose |
| --- | --- | --- | --- | --- |
| Publishable | `dy_pk_` (legacy `sk_live_`) | Yes | **No** (`401`) | Frontend reads and public access-ruled writes |
| Secret | `dy_sk_` | No | **No** (`403`) | CI/deploy, secrets, rollback, plugin management |
| MCP token | `dy_mcp_` | No | **Yes** | Scoped external AI agent access to `/api/mcp` |

**Token record fields** (stored in internal collection `mcpTokens` in self-hosted `@dyrected/core`, and per-project in `apps/cloud` following `apiKeys`):

- `id`, `projectId` (or `siteId` + `workspaceId` on Cloud)
- `name` (required human label, e.g., `"Lovable — Marketing site"`)
- `tokenHash` (unique SHA-256 hash; raw token shown **once** at creation)
- `hint` (prefix + last 4 chars, e.g., `dy_mcp_...9a2f`)
- `userId` + `userCollection` (the creating user)
- `mode`: `"read"` | `"propose"` | `"draft"` | `"publish"`
- `scopes`: `MCPScope[]`
- `collections?`: optional allowlist of collection slugs (empty = all non-excluded)
- `globals?`: optional allowlist of global slugs (empty = all non-excluded)
- `createdBy`, `expiresAt` (presets: 7d, 30d, 90d, 1y, never), `revokedAt`, `lastUsedAt` (throttled to at most once per 5 minutes)

**Resolving `user` on every request (Cloud vs self-hosted):**
- **Self-hosted:** look up `token.userId` in `token.userCollection` (the configured auth collection). If deleted/disabled, reject with `401 MCP_TOKEN_OWNER_REMOVED` and auto-revoke the token.
- **Cloud:** Cloud members live in `accounts` and have **per-project roles** in `workspaceMembers` / project role assignments (separate from customer app auth collections). On every MCP request:
  1. Look up the owning `accounts` record by `token.userId`.
  2. Verify current membership and project role on `token.siteId` (if the user was removed from the workspace or lost access to the project, immediately reject with `401 MCP_TOKEN_OWNER_REMOVED` and emit a revocation/warning event).
  3. Build the exact same `AuthenticatedUser` shape that Cloud admin routes pass into `isAccessAllowed` / `resolveAccess` (mapping Cloud project roles such as `owner` / `admin` / `developer` / `editor` to the project's access-rule context).
  4. Never trust a cached role snapshot stored on the token at creation time.

**Permission scopes:**

```ts
export type MCPScope =
  | "schema:read"          // list/inspect collections, globals, blocks, docs resources
  | "content:read"         // query, get, aggregate, search documents and globals
  | "content:propose"      // submit human-in-the-loop propose* mutations (review in AI Proposals queue)
  | "content:write:draft"  // create/update/upsert drafts on workflow-enabled collections ONLY
  | "content:publish"      // publish/transition workflow states, edit non-workflow collections & globals, trash, restore
  | "media:read"           // list/search media & folders
  | "media:write";         // upload media / import from HTTPS URL
```

**Mode presets (honest about what can affect the live site):**

| Preset | Scopes | Can change live site? |
| --- | --- | --- |
| **Read only** | `schema:read`, `content:read`, `media:read` | No |
| **Propose changes (review in admin)** | `schema:read`, `content:read`, `media:read`, `content:propose` | No — queued in **AI Proposals** until a human approves |
| **Edit drafts** | `schema:read`, `content:read`, `media:read`, `content:propose`, `content:write:draft`, `media:write` | **No** — only writes to draft/working state on collections with a workflow. On collections without a workflow (and globals), returns `MCP_SCOPE_REQUIRED` telling the caller to use `propose*` or grant `content:publish` |
| **Edit & publish (live)** | All of the above + `content:publish` | **Yes** — may update globals, edit non-workflow collections, publish drafts, trash, and restore |

- Tokens are accepted **only** via `Authorization: Bearer dy_mcp_...` (never query strings).
- Effective permission for any call is always the **intersection** of:
  1. `config.mcp.allowedScopes` (and exclusion lists)
  2. Token `scopes` (and collection/global allowlists)
  3. Collection/global `access` rules evaluated for the resolved `user`
- Tokens cannot create/revoke other tokens, read project secrets, or deploy schemas.

### 5.4 Shared Service-Backed Tool Layer

After Phase 0 fixes `ai-tools.ts`, extract the execution handlers into a neutral module (e.g., `packages/core/src/services/agent-tools.ts`) with no Vercel `ai` SDK dependency. Both:
- `createDyrectedAITools` (in-admin AI assistant)
- `createDyrectedMCPServer` (external MCP endpoint)

become thin adapters calling **`CollectionService`** and **`GlobalService`**.

Keep **existing camelCase tool names** to avoid gratuitous renames between the in-admin assistant and MCP.

### 5.5 Tool Catalog

#### Discovery & Read (existing camelCase names, backed by services + access checks)
| Tool | Scope | Notes |
| --- | --- | --- |
| `listCollections` | `schema:read` | Filters excluded, `_`-prefixed, and AI-internal collections |
| `getCollectionSchema` | `schema:read` | Includes fields, blocks/variants, labels, descriptions, workflow states, `useAsTitle`, `hasWorkflow`, `hasTrash` |
| `listGlobals` | `schema:read` | Filters excluded globals |
| `getGlobalSchema` | `schema:read` | Access-checked; omits `data` if caller lacks `read` access; field-level read rules + read hooks applied via `GlobalService` |
| `queryCollection` | `content:read` | Calls `CollectionService.find` (applies row-level `where`, field-level read rules, read hooks); caps `limit <= 100`; PII-sanitized |
| `getDocument` | `content:read` | Calls `CollectionService.findById` (or slug lookup via `find`) |
| `aggregateCollection` | `content:read` | Reuses `findForbiddenAggregateFields` guard + row-level access filter |
| `searchContent` | `content:read` | Enforces row-level `resolveAccess` filter; never leaks unauthorized chunks |

#### Proposal Mode (existing camelCase names, fixed in Phase 0)
| Tool | Scope | Notes |
| --- | --- | --- |
| `proposeCreateDocument` | `content:propose` | Creates pending `AIAction` proposal (`source: "mcp"`, 7-day default TTL) |
| `proposeUpdateDocument` | `content:propose` | Includes diff against current document |
| `proposeDeleteDocument` | `content:propose` | Refused if trash is disabled on the collection; otherwise proposes moving to Trash (never hard delete) |
| `proposeRestoreDocument` | `content:propose` | Proposes restoring from Trash |
| `proposeUpdateGlobal` | `content:propose` | Creates pending proposal for a global |

#### Direct Write Mode (new, camelCase)
| Tool | Scope | Notes |
| --- | --- | --- |
| `validateDocument` | `content:read` | Dry-run validator using the new strict recursive schema validator (no DB write); returns exact field/block errors |
| `createDocument` | `content:write:draft` (workflow) / `content:publish` (no workflow) | On workflow collections, saves in the initial draft state unless `publish: true` **and** token holds `content:publish`. On non-workflow collections, requires `content:publish` |
| `updateDocument` | `content:write:draft` (workflow) / `content:publish` (no workflow) | Partial patch (merges safely rather than wiping omitted fields); calls `CollectionService.update`; validates affected fields & nested blocks |
| `upsertDocument` | `content:write:draft` (workflow) / `content:publish` (no workflow) | Idempotent write matched by `matchField` (e.g., `slug` or unique field) — prevents duplicates on retry during seeding |
| `updateGlobal` | `content:publish` | Partial patch via `GlobalService.update`; requires `content:publish` because globals have no draft state (use `proposeUpdateGlobal` in draft/propose mode) |
| `publishDocument` | `content:publish` | Transitions a document via the collection's workflow engine |
| `trashDocument` | `content:publish` | Moves document to Trash via `trash.ts`; refused if trash is disabled (never hard deletes) |
| `restoreDocument` | `content:publish` | Restores document from Trash, gated by `restore` access |

#### Media Tools (new, camelCase)
| Tool | Scope | Notes |
| --- | --- | --- |
| `listMedia` | `media:read` | Filter by folder, mimeType, search query; returns ID, URL, alt, dimensions |
| `listMediaFolders` | `media:read` | Lists folder hierarchy |
| `uploadMediaFromUrl` | `media:write` | Server-side HTTPS fetch with SSRF protection (blocks loopback, link-local, RFC1918/private CIDRs, metadata IPs, non-HTTPS, > `maxBytes`, invalid MIME, re-checks every redirect) |
| `uploadMediaBase64` | `media:write` | Direct small asset upload (subject to `maxBytes` and MIME allowlist) |

#### Tool Annotations (required from Phase 2 for marketplaces & client confirmation prompts)
Every MCP tool declares explicit MCP annotations and keeps **one operation per tool** (no generic catch-all `apiRequest` tool):
- **Read & dry-run tools** (`listCollections`, `getCollectionSchema`, `listGlobals`, `getGlobalSchema`, `queryCollection`, `getDocument`, `aggregateCollection`, `searchContent`, `validateDocument`, `listMedia`, `listMediaFolders`): `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- **Proposal tools** (`propose*`): `readOnlyHint: false`, `destructiveHint: false` (queued for human review, no content mutation)
- **Draft/media write tools** (`createDocument`, `updateDocument`, `upsertDocument`, `uploadMediaFromUrl`, `uploadMediaBase64`): `readOnlyHint: false`, `destructiveHint: false` (`idempotentHint: true` on `upsertDocument`; `openWorldHint: true` on `uploadMediaFromUrl`)
- **Live / destructive tools** (`updateGlobal`, `publishDocument`, `trashDocument`, `restoreDocument`): `readOnlyHint: false`, `destructiveHint: true` (triggers confirmation in clients such as Claude, Lovable, and Bolt)
- Keep tool descriptions concise, factual, and free of hidden prompt instructions.

### 5.6 MCP Resources

Expose live read-only context via `resources/list` and `resources/read` (gated by `schema:read`):

| URI | Content |
| --- | --- |
| `dyrected://schema` | Complete active schema summary (collections, globals, blocks, variants, workflows, icons) |
| `dyrected://schema/collections/{slug}` | Full JSON schema + human labels/descriptions for one collection |
| `dyrected://schema/globals/{slug}` | Full JSON schema + human labels/descriptions for one global |
| `dyrected://openapi` | Generated OpenAPI spec from `generateOpenApi` |
| `dyrected://instructions` | Project-specific editing rules (active workflows, which collections require `content:publish`, reminder to use HTML for rich text and valid `blockType` values) |
| `dyrected://docs/index` | Curated concise guide (Cloud or self-hosted `llms-*.txt` summary bundled from `@dyrected/knowledge`) |

### 5.7 Validation & Audit Schema Work (Explicit New Scope)

Do **not** assume the existing server already enforces strict validation or token audit attribution:

- **Recursive schema/block validator (new work):** Today the server validates fields inside blocks inconsistently — it skips that check on workflow collections and accepts unknown `blockType` slugs. Build a single recursive validator covering top-level fields, `blocks` (rejecting unknown `blockType` slugs), `array`, `group`, `tabs`, `required`, select/radio options, URL/email format, `maxLength`, and `richText` sanity checks.
  - Run it unconditionally on **all MCP writes** and `validateDocument` (returning structured `{ path: "layout.1.heading", code: "REQUIRED", message: "..." }` errors).
  - Keep it **MCP-only** at first. REST writes behave as they do today, so live clients do not break. Extending it to REST is a separate, later decision.
- **Audit history schema change (new work):** Today `AuditService` (`packages/core/src/services/audit.service.ts`) writes to `__audit` **only** on collections with `audit: true`, and `__audit` has no fields for token or client metadata.
  - Extend `__audit` with optional `source` (`"admin" | "rest" | "mcp" | "ai-proposal" | "server"`), `tokenId`, `tokenName`, and `clientName` fields (via safe additive schema update).
  - For MCP writes: write to `__audit` on collections with `audit: true`. For collections with `audit: false` (and anything else `__audit` does not cover), write a metadata row to an internal `mcpLogs` collection: `tokenId`, `tokenName`, `clientName`, tool, collection or global, document ID, outcome and timestamp. **No document snapshots or field values.**

### 5.8 Actionable Errors

Every error names the exact setting or command that fixes it:
- `MCP_DISABLED` — names `mcp.enabled: true` in `dyrected.config.ts` (or **Settings → AI & MCP** on Cloud).
- `INVALID_MCP_TOKEN` — names **Settings → AI & MCP → Create token** to issue a `dy_mcp_` token.
- `MCP_TOKEN_OWNER_REMOVED` — explains the creating user no longer has access to the project; revoke and create a token under an active member.
- `PUBLISHABLE_KEY_NOT_ALLOWED` — explains `dy_pk_` keys are browser-safe and cannot access `/api/mcp`; points to **Settings → AI & MCP**.
- `SECRET_KEY_NOT_ALLOWED` — explains `dy_sk_` keys are for `npx dyrected deploy` and CI; points to **Settings → AI & MCP** for a scoped `dy_mcp_` token.
- `MCP_SCOPE_REQUIRED` — names the exact missing scope (e.g., `content:publish` for globals or collections without a workflow) and points to `propose*` or changing the token preset.
- `MCP_COLLECTION_FORBIDDEN` — names the collection slug and points to the token allowlist or `mcp.excludeCollections`.
- `TRASH_DISABLED` — names `trash: { enabled: true }` on the collection config so deletes can be safely trashed instead of permanently deleted.

---

## 6. Part 2 — Admin UI (`@dyrected/admin`) & Cloud Dashboard (`apps/dashboard`)

Keep `@dyrected/admin` thin — it manages configuration, tokens, and proposal review; it never runs the MCP server.

### 6.1 **Settings → AI & MCP**

Present in both `@dyrected/admin` (self-hosted & embedded) and `apps/dashboard` (Cloud):

1. **Status & Endpoint card** — Enabled/Disabled toggle (Cloud respects `mcp.enabled: false` hard kill-switch from code) and copyable MCP URL (`/api/mcp` on self-hosted; `https://mcp.dyrected.com/projects/:projectId` and project-host `/api/mcp` on Cloud).
2. **Connect your AI tool** — Copyable snippets (tabs: **Lovable / Bolt / v0 / Replit**, **Antigravity**, **Claude**, **Cursor**, **Generic HTTP**). Note clearly whether each client takes a bare token or a full `Authorization: Bearer dy_mcp_...` header (for Antigravity, output the `mcp_config.json` `serverUrl` + `headers` block and the `agy mcp add --header` command). On Cloud, highlights OAuth connect (`mcp.dyrected.com`) first and manual `dy_mcp_` token second.
3. **Access tokens table** — Create token dialog (name, preset mode with clear *"Can change live site?"* label, optional collection/global allowlist, expiry), one-time raw secret reveal, and instant Revoke. Columns: Name, Mode, Hint (`dy_mcp_...`), Created by, Last used, Expires, Actions.
4. **Connected OAuth apps** (Cloud dashboard only) — Client name, granted projects, scopes, last used, Revoke.
5. **AI Proposals count & shortcut** — Links to the new **AI Proposals** review queue page.

### 6.2 New Page: **AI Proposals** Review Queue (Phase 2)

No review queue exists today. `router.ts:1577-1579` only registers get-by-ID, execute and reject, and all five `propose*` tools expire proposals after 30 minutes (`ai-tools.ts:702, 853, 991, 1113, 1205`). MCP proposals need:

- `GET /api/ai/actions`: paginated, filterable by `status`, `source`, `targetCollection` and `targetGlobal`, scoped to the caller's project and permissions.
- A longer expiry: **7 days** by default for `source: "mcp"`, set by `mcp.proposalTtlSeconds`. In-admin chat proposals keep 30 minutes. The Phase 0 stale-record check must be in place first.

The queue view:
- Lists `pending`, `executed`, `rejected`, and `expired` proposals (default filter: `pending`).
- Shows source (`admin-chat` vs `mcp`), token/client name, target collection/global, operation type, summary, expiry timestamp, and field-level before/after diff.
- Actions: **Approve** (`POST /api/ai/actions/:id/execute`) and **Reject** (`POST /api/ai/actions/:id/reject`), gated by the reviewer's actual access permissions.
- Respects `admin.features` white-labeling (hidden from client Editors unless explicitly enabled; visible to Owner/Admin/Developer by default).
- Verify at desktop (`1280×900`) and mobile (`390×844`) widths per `AGENTS.md`.

---

## 7. Part 3 — Global Cloud MCP Gateway (`mcp.dyrected.com`)

A thin stateless Hono service in `dyrected-pro/apps/cloud` (or sibling deployable entry) that gives Cloud users a **single connector URL** with browser-based OAuth — no pasting keys into chat.

> **Verified client authentication support (Phase 2 vs Phase 3 order confirmed):**
>
> | Client | Static Bearer / API key header | OAuth 2.1 | Notes |
> | --- | --- | --- | --- |
> | **Lovable** | Yes (`Bearer token or API key`) | Yes *(default)* | Connectors → Add custom → MCP server. |
> | **Bolt.new** | Yes (`API Key`) | Yes (`MCP OAuth`) | Supports HTTP/SSE remote servers with API Key, MCP OAuth, or None. |
> | **v0** | Yes (`Bearer Token` / `Custom Headers`) | Yes (`OAuth`) | Supports `none`, `bearer`, `custom-headers`, and `oauth` (UI & API). |
> | **Replit** | Yes (custom header `Authorization: Bearer <token>`) | Yes (OAuth discovery) | Uses custom headers for static tokens; OAuth when server returns discovery metadata. |
> | **Google Antigravity** (App, IDE, CLI) | Yes (`serverUrl` + `headers` / `agy mcp add --header`) | Yes (PKCE `S256` + DCR) | Streamable HTTP only (no legacy `/sse`); custom OAuth uses `https://antigravity.google/oauth-callback`. |
>
> Because all five support static Bearer / custom-header auth, **Phase 2 (`/api/mcp` + `dy_mcp_`) already works for builders and IDEs without reordering Phases 2 and 3.** Phase 3 (`mcp.dyrected.com` OAuth 2.1) remains valuable because OAuth is the default UX and eliminates pasting tokens.
>
> **Phase 2 `401` detail:** Before Phase 3 OAuth is live, return a plain `401` JSON error from `/api/mcp` **without** a `WWW-Authenticate: Bearer resource_metadata="..."` header pointing to nonexistent metadata, so OAuth-default clients don't fail discovery when a user chooses Bearer/API key auth.

### 7.1 Two URL Shapes

| URL | Use case |
| --- | --- |
| `https://mcp.dyrected.com/projects/:projectId` | Single-site builders (Lovable, Bolt, v0, Cursor) — zero ambiguity about which project is being edited |
| `https://mcp.dyrected.com` | Multi-project operators (Claude Desktop / agency workspaces) — adds `listProjects` and accepts `projectId` (or defaults when only one project is granted) |

### 7.2 OAuth 2.1 Flow

- Implement OAuth 2.1 Authorization Code + **PKCE (S256 required)**, **RFC 9728 Protected Resource Metadata** (`/.well-known/oauth-protected-resource`), `/.well-known/oauth-authorization-server`, and **RFC 8707 Resource Indicators** (audience binding).
- Unauthenticated requests to `mcp.dyrected.com` return `401 Unauthorized` with `WWW-Authenticate: Bearer resource_metadata="..."`.
- Support **Dynamic Client Registration (RFC 7591)** and **Client ID Metadata Documents (CIMD)** where provided, with rate limiting and allowlisted redirect schemes (`https://` and loopback `http://127.0.0.1` / `localhost` for desktop tools).
- **Consent screen** (`app.dyrected.com/oauth/mcp`):
  - Shows client name and redirect origin.
  - Lets the user pick **project(s)** (only projects where they hold edit/admin access) and **permission mode** (*Read only / Propose / Edit drafts / Edit & publish (live)*).
  - Issues hashed short-lived access tokens (1h) + rotating refresh tokens (30d, revocable instantly).
- **Dispatch:** Verifies token + audience + owning account's live project role, resolves schema + workspace DB context, and forwards to the exact same `@dyrected/core` MCP handler.

### 7.3 Marketplace & Partner Distribution (Post-Phase 3)

Wait until `https://mcp.dyrected.com` (Phase 3 OAuth 2.1) is live before submitting — directories expect one stable public HTTPS URL and OAuth, not per-project endpoints.

| Channel | Submission path | Requirements / Notes |
| --- | --- | --- |
| **Lovable** | Curated built-in connector catalog (no open self-serve portal) | Today: ship copy-paste steps for **Connectors → Add custom → MCP server** (`https://mcp.dyrected.com/projects/:projectId` or `/api/mcp` with Bearer token). Later: pitch Lovable partnerships once OAuth 2.1 and real usage are live. |
| **Bolt.new** | Curated built-in connector catalog (no open self-serve portal) | Today: ship copy-paste steps for **`+` → Connectors → Manage Connectors → Custom MCP Server** (`HTTP` transport + OAuth or API Key). Later: pitch Bolt partnerships once OAuth 2.1 and real usage are live. |
| **Replit** | Curated catalog (`replit.com/integrations`, no open self-serve form) | Today: ship copy-paste steps for **Settings → Integrations → Add custom → Add personal/workspace MCP server** (OAuth discovery or custom header `Authorization: Bearer dy_mcp_...`). Later: partner outreach via Replit's partner program once OAuth 2.1 and real usage are live. |
| **v0 / Vercel Marketplace** | Formal partner application (`vercel.com/marketplace`) | Highest effort, highest Next.js/v0 upside: requires a public HTTPS **Provider API** (plan selection, resource provisioning/update/delete, config JSON schemas, env-var injection) plus **Billing API** integration (installation- or resource-level, USD decimals, usage/invoices/webhooks) in addition to MCP exposure inside v0 and Vercel Agent. Treat as a dedicated follow-up after Phase 3. |
| **Official MCP Registry** | Self-serve (`registry.modelcontextprotocol.io`) | Publish `server.json` with `remotes` (`type: "streamable-http"`) pointing to `https://mcp.dyrected.com` under a verified reverse-DNS name (`com.dyrected/mcp` or `io.github.dyrected/...`) using `mcp-publisher`. |
| **Claude Connectors Directory** | Self-serve portal (`claude.ai/directory/manage`) | Requires live Streamable HTTP (<10 s discovery), OAuth 2.1 + PKCE `S256` (`oauth_cimd`, `oauth_dcr`, or pre-registered client), RFC 8414 + RFC 9728 metadata, `401` + `WWW-Authenticate`, mandatory `readOnlyHint`/`destructiveHint` annotations, one op per tool, and clean descriptions. |
| **Glama & Smithery** | Self-serve directories | Public `streamable-http` URL, ownership verification, brand name, description, square logo (and optional `smithery.yaml` if offering a CLI wrapper). |
| **IDE plugin catalogs** (Antigravity, Cursor, etc.) | Package as a plugin | Bundle the **Dyrected skill + remote MCP server pointer** (`https://mcp.dyrected.com`) for one-click install. |

**Deprioritized:** **Tempo** (desktop IDE using local coding agents — already covered by standard MCP + skill), **Base44** (closed all-in-one backend with its own DB/auth), and **Firebase Studio** (wound down new signups/workspaces in mid-2026).

---

## 8. Part 4 — Git Auto-Deploy (`dyrected-pro/apps/cloud` + GitHub)

Keeps `POST /cloud/workspaces/sites/:siteId/deployments` as the **single deploy path** while removing the terminal for Lovable, Bolt, and v0 users.

### 8.1 Security Boundary (Non-Negotiable)

Bundling `dyrected.config.ts` imports and executes user TypeScript/JavaScript. **Never** run `dyrected bundle` inside the main `apps/cloud` API process or with platform secrets in env.

#### Stage A (Ship first — zero untrusted execution on Dyrected infra)
**1-Click GitHub Action Setup** inside Cloud Dashboard (**Settings → Deployments → Connect GitHub**):
- Generates a ready-to-commit `.github/workflows/dyrected-deploy.yml`:
  - Triggers on `push` to the chosen production branch when `dyrected.config.ts` (or configured paths) changes.
  - Runs `npx dyrected deploy` with `DYRECTED_URL`, `DYRECTED_PROJECT_ID`, and `DYRECTED_SECRET_KEY` (stored as GitHub repo secrets).
  - Fails loudly in GitHub Checks on compatibility errors or `422 PLUGIN_CONFLICT`.

#### Stage B (Full zero-config experience)
**Dyrected Cloud GitHub App + Ephemeral Build Runner:**
- User installs the Dyrected GitHub App, chooses repo, production branch, root dir / `configPath` (supports monorepos), and optional custom components entry.
- On `push` webhook (signature-verified via `X-Hub-Signature-256`, deduplicated by `deliveryId` + commit SHA):
  1. Ignore non-production branches and PRs (matching `previewBuild()` safety in `packages/cli/src/commands/deploy.ts`).
  2. Ignore commits that don't touch the config path, files under the project root, or dependency manifests (`package.json` / lockfile) — optional "always deploy on branch push" toggle.
  3. Enqueue a job in Redis/BullMQ for an **isolated ephemeral build container**:
     - Install dependencies with **scripts disabled** (`npm ci --ignore-scripts` / `pnpm install --frozen-lockfile --ignore-scripts`).
     - **Keep `DYRECTED_SECRET_KEY` and all deploy/platform credentials OUT of the build container.** The container only produces a bundle directory (`manifest.json`, `schema.json`, `server.js`, optional `components.js`).
     - Enforce strict CPU/memory/time caps (e.g., 2 min max) and shallow read-only clone.
  4. A **trusted control-plane worker** validates the bundle output and activates it through the exact existing pipeline (`ensureSchemaRecord` + `pluginService.activate()`).
  5. Post a **GitHub Check Run** with success summary (version, function count, changed collections/globals) or exact failure findings / `422 PLUGIN_CONFLICT`.
  6. Record `source: "github"`, `commitSha`, `commitUrl`, `branch`, and `buildLogId` on the deployment row for visibility and one-click rollback.

### 8.2 Data Model (`apps/cloud`)

Add `projectGitConnections` internal collection (one active connection per project in v1):
- `siteId`, `workspaceId`, `installationId`, `repoFullName`, `repoId`, `branch`, `rootDir`, `configPath`, `componentsPath?`, `enabled`, `lastCommitSha`, `lastStatus`, `lastError`, `connectedBy`, `createdAt`, `updatedAt`.

Extend `deployments` with optional metadata:
- `source`: `"cli"` | `"github"` | `"github-action"`
- `commitSha?`, `commitUrl?`, `branch?`, `buildLogId?`

---

## 9. Part 5 — Homepage, Zero-Terminal Prompt & Tooling

### 9.1 `www.dyrected.com` Homepage (`dyrected-pro/apps/www`)

Update `StartCommand.tsx` and `home.ts` to offer **three** paths (final tab order pending traffic check — see Section 14):

| Tab | Audience | Action |
| --- | --- | --- |
| **AI builder** | Lovable, Bolt, v0, Replit | Primary **Copy setup prompt** button (`SETUP_PROMPT_BUILDER`), short note: *"Paste into Lovable, Bolt or v0. No terminal needed."* + quiet link to `/guide` |
| **AI agent** | Claude Code, Cursor, Windsurf | `npx skills add dyrected/agent-skills@dyrected` + example `/dyrected` request |
| **Terminal** | Manual setup | `npx dyrected init` |

Also update `/guide` (`SetupGuide.tsx`):
- Add a **"Builder can't open links? Copy full guide"** secondary button.
- Phase 1 steps: **1. Paste prompt → 2. Connect GitHub Action auto-deploy → 3. Edit content in Admin**. *(Add MCP as step 3 only after Phase 2/3 actually ships!)*

### 9.2 `@dyrected/knowledge`

- Add `SETUP_PROMPT_BUILDER` (and `setup-guide-builder.md`) with **no** `npx skills add` and **no** `npx dyrected init` shell requirements.
  - Instructs the builder to install `@dyrected/react` / `@dyrected/sdk` via its built-in package tool, preserve the existing design, wait for plain-language approval before writing code, write declarative Cloud-compatible `dyrected.config.ts`, wire reads & live preview, and guide the user to GitHub Action auto-deploy (never asking for `DYRECTED_SECRET_KEY` in chat).
  - **Do not mention MCP in `SETUP_PROMPT_BUILDER` until Phase 2/3 ships.**
- Keep `SETUP_PROMPT_CLOUD` and `SETUP_PROMPT_SELF_HOSTED` for CLI-capable coding agents.
- Add skill reference under `packages/knowledge/src/skill/references/mcp.md` when Phase 2 ships.
- Regenerate `apps/docs/public/llms.txt`, `llms-full.txt`, and `setup-guide-*.md`.

### 9.3 `dyrected doctor` (`packages/cli`)

Add diagnostic checks (with `--json` support) when Phase 2 ships:
- Warn if `mcp.enabled: true` is set with `media.allowUrlFetch: true` or broad `allowedScopes` including `content:publish`.
- Flag any `dy_mcp_` value under a public prefix (`NEXT_PUBLIC_`, `NUXT_PUBLIC_`, `VITE_`) as an **error** naming the variable to remove.
- Warn if `mcp.enabled: true` on a collection with `trash` disabled (explains `trashDocument` / `proposeDeleteDocument` will refuse deletes).
- Remind Cloud projects without a `build`/CI deploy script that `dyrected deploy` or Git auto-deploy is required when `dyrected.config.ts` changes.

---

## 10. Documentation Plan (`apps/docs`)

Follow `apps/docs/DOCS_PHILOSOPHY.md` and use the `/api-doc-hitl` skill when authoring docs.

### New pages
- `apps/docs/content/docs/guides/ai-and-coding-agents/ai-app-builders.mdx` — Full zero-terminal flow for Lovable, Bolt, v0, and Replit.
- `apps/docs/content/docs/guides/ai-and-coding-agents/mcp-server.mdx` — What MCP enables, Cloud (`mcp.dyrected.com` OAuth) vs self-hosted (`/api/mcp` tokens), permission modes (clearly distinguishing **Edit drafts** vs **Edit & publish (live)**), **AI Proposals** review queue, audit attribution, and client snippets.
- `apps/docs/content/docs/deployment-and-operations/cloud/git-auto-deploy.mdx` — Stage A GitHub Action and Stage B GitHub App, branch safety, Check Runs, `422 PLUGIN_CONFLICT`, and rollback.
- `apps/docs/content/docs/reference/mcp-tools.mdx` — Exact reference for every camelCase tool, resource URI, scope, validation error code, and rate limit.

### Updated / cleaned-up pages
- `deployment-and-operations/plugins-and-extensions/__mcp.mdx` (and its `meta.json` entry) — currently an old empty stub from the `@dyrected/mcp` plan; remove it (or redirect it to `guides/ai-and-coding-agents/mcp-server.mdx`).
- `guides/ai-and-coding-agents/meta.json` and `deployment-and-operations/cloud/meta.json`.
- `guides/ai-and-coding-agents/set-up-in-four-steps.mdx` — show AI builder / Coding agent / Manual.
- `guides/ai-and-coding-agents/setting-up-your-cloud-site.mdx` — replace manual export workaround with Git auto-deploy (and MCP once shipped).
- `guides/ai-and-coding-agents/add-dyrected-skill-to-your-agent.mdx` — short comparison table: **Skill** vs **Prompt** vs **MCP**.
- `guides/ai-and-coding-agents/using-the-dyrected-prompt.mdx` — link to `ai-app-builders.mdx`.
- `deployment-and-operations/cloud/api-keys.mdx` — document `dy_mcp_` alongside `dy_pk_` and `dy_sk_`.
- `editor-experience/ai-assistant.mdx` — cross-link in-admin assistant vs external MCP and the **AI Proposals** queue.
- `self-hosting/overview.mdx` — how self-hosted apps enable and secure `/api/mcp`.

---

## 11. Security, Limits & Telemetry

| Threat / Risk | Mitigation |
| --- | --- |
| AI/MCP proposal bypasses hooks or permanently deletes | Phase 0 routes all executions through `CollectionService` / `GlobalService`; refuses permanent delete and collections without trash |
| Read tool leaks private globals or row-restricted records | Phase 0 adds access checks to `getGlobalSchema`, row-level filtering to `rag.service.ts`, and routes `queryCollection` through `CollectionService` |
| Token leaked in browser bundle | `dy_mcp_` rejected via `?apiKey=`; `doctor` flags public env prefixes; tokens shown once, SHA-256 hashed at rest |
| "Edit drafts" accidentally changes live site | `content:write:draft` refuses non-workflow collections and globals; requires `content:publish` (or `propose*`) |
| Former team member retains agent access | Live lookup of `accounts` + per-project role on every Cloud request; immediate `401 MCP_TOKEN_OWNER_REMOVED` |
| Agent corrupts nested blocks or rich text | New recursive validator runs on all MCP writes and `validateDocument`; rejects unknown `blockType` slugs |
| SSRF via `uploadMediaFromUrl` | HTTPS only, block private/loopback/link-local/metadata IPs (after DNS resolution and every redirect), size & MIME caps |
| Untrusted code or stolen key in Git auto-deploy | Stage A uses user's GitHub Actions; Stage B uses `--ignore-scripts` and keeps `DYRECTED_SECRET_KEY` out of the build container |
| Cloud middleware / config mismatch | `/api/mcp` accepts `Authorization: Bearer dy_mcp_` without `x-api-key` (`boot.ts:160`); `onSchemaFetch` forwards `mcp` (`config.ts:1101`) |
| Abuse / runaway agent loops | Per-token rate limit (`rateLimitPerMinute`, default 120), `queryCollection` `limit <= 100`, payload size caps |

**Telemetry events (PostHog, non-PII):** `mcp_token_created`, `mcp_token_revoked`, `mcp_oauth_connected`, `mcp_tool_called` (`tool`, `mode`, `outcome`, `durationMs` — never payloads/content), `git_auto_deploy_connected`, `git_auto_deploy_triggered`, `git_auto_deploy_succeeded`, `git_auto_deploy_failed`, `home_start_command_copied` (add `option: "ai builder"`).

---

## 12. Phased Rollout

### Phase 0 — AI Tool & Proposal Safety Fixes *(Standalone PR, blocking Phase 2)*
- Reproduce and fix defects in `ai.controller.ts`, `ai-tools.ts`, and `rag.service.ts` (Section 3).
- **Exit criteria:** Tests prove `executeAction` runs hooks/workflows/audit, never hard-deletes, and refuses a stale proposal; `getGlobalSchema` enforces read access; `searchContent` enforces row-level filters and returns no field-restricted text; `queryCollection` runs field-level read rules and hooks.

---

### Phase 1 — Zero-Terminal Entry & Prompt Cleanup *(Fast Win, no MCP dependency)*
- Add `SETUP_PROMPT_BUILDER` + `setup-guide-builder.md` in `@dyrected/knowledge` (**without** mentioning MCP yet).
- Add **AI builder** tab to `StartCommand.tsx` on `www.dyrected.com` and "Copy full guide" button on `/guide`.
- Ship Stage A **1-click GitHub Action workflow** snippet on Cloud Dashboard Deployments page.
- **Exit criteria:** A Lovable/Bolt user starts from `www.dyrected.com` with no `npx skills add` command and auto-deploys `dyrected.config.ts` via GitHub Actions without a terminal.

### Phase 2 — Core MCP Engine (`@dyrected/core`) + Admin UI (`@dyrected/admin`)
- Extract service-backed neutral handlers into `agent-tools.ts` (keeping camelCase tool names).
- Add `GET /api/ai/actions`, the 7-day expiry for MCP proposals, and the **AI Proposals** review queue in `@dyrected/admin`.
- Add `mcp` config contract + forward it in Cloud `onSchemaFetch` (`config.ts:1101`).
- Update Cloud middleware (`boot.ts:160`) to accept `Authorization: Bearer dy_mcp_` on `/api/mcp` without `x-api-key`.
- Add `dy_mcp_` tokens + live user/project-role resolution, strict recursive block/field validator, `__audit` actor metadata fields, `mcpLogs`, direct draft/publish/upsert/trash/restore/media tools, and MCP resources.
- Build **Settings → AI & MCP** UI (Cloud default: **off**).
- Add `dyrected doctor` checks, `packages/knowledge/src/skill/references/mcp.md`, and docs (including removing/redirecting `__mcp.mdx`).
- **Exit criteria:** Both self-hosted and Cloud expose `/api/mcp`; Bearer-capable MCP clients (Claude Code, Cursor) can inspect schema, submit proposals visible in **AI Proposals**, edit drafts on workflow collections, upload media, and see token attribution in Audit History.

### Phase 3 — Global Cloud MCP Gateway (`mcp.dyrected.com`)
- Implement OAuth 2.1 + PKCE S256 + RFC 9728 + RFC 8707 + DCR/CIMD + consent screen on `app.dyrected.com/oauth/mcp` (ensuring `https://antigravity.google/oauth-callback` and loopback redirects work cleanly alongside builder callbacks).
- Deploy `https://mcp.dyrected.com` (and `/projects/:projectId`) forwarding to `@dyrected/core`.
- Add OAuth grant management to `apps/dashboard` and update `SETUP_PROMPT_BUILDER` / `ai-app-builders.mdx` to include MCP.
- Prepare `server.json` and submit `https://mcp.dyrected.com` to open registries/directories (Official MCP Registry, Claude Connectors Directory, Glama, Smithery); begin partner outreach for Lovable/Bolt built-in catalogs and evaluate Vercel Marketplace (Section 7.3).
- **Exit criteria:** Users connect OAuth-based AI builders, Antigravity, and Claude with zero manual key copying, pick project + mode, and edit content end to end.

### Phase 4 — Cloud GitHub App Auto-Deploy
- Register Dyrected Cloud GitHub App, webhook handler, `projectGitConnections` collection, isolated ephemeral build container (`--ignore-scripts`, no deploy secret in container), trusted control-plane upload to `POST /deployments` + `pluginService.activate()`, and GitHub Check Run reporting.
- **Exit criteria:** Pushing `dyrected.config.ts` from Lovable/Bolt/v0 to GitHub automatically bundles, checks compatibility, activates (or posts an actionable Check Run failure), and records the commit in Deployments.

---

## 13. Acceptance Criteria & Verification

- [ ] **Phase 0 fixes proven by tests:** `executeAction` runs hooks/workflows/audit, refuses hard deletes / trash-off deletes, and refuses a proposal whose record changed; `getGlobalSchema` blocks unauthorized data reads; `searchContent` respects row-level `where` filters and returns no field-restricted text; `queryCollection` enforces field-level read rules & hooks.
- [ ] **AI Proposals queue works:** `GET /api/ai/actions` lists pending/executed/rejected/expired proposals; Admin queue renders diffs and Approve/Reject actions cleanly at `1280×900` and `390×844`; MCP proposals stay alive for 7 days by default.
- [ ] **Cloud integration works end to end:** `POST /sites/:siteId/api/mcp` with only `Authorization: Bearer dy_mcp_...` succeeds (no `x-api-key` required); `onSchemaFetch` forwards `mcp` config so `enabled: false` and `excludeCollections` are enforced on Cloud.
- [ ] **Access, scopes & presets:** `dy_pk_` gets `401`, `dy_sk_` gets `403`, removed members get `401 MCP_TOKEN_OWNER_REMOVED`, and `content:write:draft` refuses non-workflow collections and globals.
- [ ] **Validation & audit:** Strict recursive validator rejects unknown `blockType` and missing nested block fields with field-level errors before writing; `__audit` records `source`, `tokenId`, `tokenName`, and `clientName` on audited collections; MCP writes elsewhere leave an `mcpLogs` row with no document data; REST write validation is unchanged.
- [ ] **Media & safety:** `uploadMediaFromUrl` blocks SSRF targets (including DNS resolution and redirects); no hard-delete tool exists; `trashDocument` uses Trash.
- [ ] **Admin UI:** `Settings → AI & MCP` and **AI Proposals** pass `vitest run`, `tsc --noEmit`, and visual screenshot checks at `1280×900` and `390×844`.
- [ ] **Cloud OAuth gateway:** PKCE S256, RFC 9728, and RFC 8707 audience binding enforced; revocation stops subsequent calls immediately.
- [ ] **Git auto-deploy:** Stage B installs with `--ignore-scripts` and zero deploy secrets in build container; non-production branch pushes never touch live; `422 PLUGIN_CONFLICT` leaves live pointers untouched and posts a clear Check Run failure.
- [ ] **Completeness:** All docs pages in Section 10 (including `__mcp.mdx` cleanup), skill reference, regenerated `llms*.txt`, and `dyrected doctor` checks ship before completion.

---

## 14. Decisions

### Confirmed
1. **Cloud MCP default:** **Off** until explicitly toggled on in **Settings → AI & MCP** (one click).
2. **Token identity:** Executes as the **creating user**, checked live on every request (Cloud: `accounts` + per-project role), rejected and revoked when they leave the project.
3. **Git auto-deploy runner:** **GitHub Action first** (Stage A in Phase 1), isolated build container later (Stage B in Phase 4).
4. **Audit coverage for non-audited collections:** metadata-only rows in `mcpLogs`, no document snapshots.
5. **Strict block validation:** **MCP-only** at first; REST is unchanged.
6. **Builder & IDE MCP auth:** Lovable, Bolt.new, v0, Replit, and Google Antigravity all support both static Bearer / custom-header auth and OAuth 2.1 — keeping Phase 2 (`/api/mcp` + `dy_mcp_`) ahead of Phase 3 (`mcp.dyrected.com` OAuth gateway).

### Still Open
1. **Homepage tab order on `www.dyrected.com`:** Put **AI builder** first/default, or between **Terminal** and **AI agent**? *(Depends on traffic split between devs and Lovable/Bolt/v0 users.)*
