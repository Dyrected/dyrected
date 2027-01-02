# @dyrected/knowledge

## 0.11.0

### Minor Changes

- 02bc583: `dyrected init` can now connect a Dyrected Cloud project: you approve a short code in the browser, pick or create a project, and its values are written to a git-ignored env file with no key printed. New flags: `--project <id>`, `--create-project <name>`, `--skip-signin` and `--url`.

### Patch Changes

- f865b38: The Setup page for self-hosted apps now has two steps, waits for your content and updates when it arrives, and has an Invite editor button that opens the invite with the editor role chosen. It opens after you create the first admin account. A new project with only accounts and uploads no longer counts as having content.
  - @dyrected/core@2.50.0

## 0.10.6

### Patch Changes

- a0a8956: - `llms-full.txt` keeps the `import` lines in code samples.
  - The MCP address is given as `/dyrected/api/mcp` for Next.js and Nuxt apps.
- Updated dependencies [07a059c]
- Updated dependencies [2272607]
- Updated dependencies [75648ce]
- Updated dependencies [f15be45]
- Updated dependencies [8f8557f]
  - @dyrected/core@2.49.0

## 0.10.5

### Patch Changes

- ec2ffc0: Connecting an AI tool now asks what it can see: **All content** or **Only what I pick**, with nothing chosen for you. **AI tools** has a new **Edit access** button that changes it later, without reconnecting.

  A change in behaviour for scripts that create tokens: `POST /api/mcp/tokens` now needs `access`, either `"all"` or `{ collections, globals }`, in place of the top-level `collections` and `globals`. Tokens you already have keep what they could see. A custom `mcpTokenStore` needs `updateAccess` to offer **Edit access**.

- 294964c: `secretRef()` now works without a `secrets` provider: it reads the environment variable of that name. This fixes plugins declared in `dyrected.config.ts` on Cloud, such as notifications, which failed at delivery with "`config.secrets` is not set". Upgrade and redeploy to pick it up.

  A `secrets` provider, when you set one, is still the only source. A self-hosted form builder whose shared secret is in the environment now salts visitor hashes with it, so its per-visitor limit starts over once.

- Updated dependencies [ec2ffc0]
- Updated dependencies [294964c]
  - @dyrected/core@2.47.0

## 0.10.4

### Patch Changes

- f6d7e63: AI tools now apply privacy settings at every depth, inside `object`, `array` and `blocks` fields, and can no longer filter, sort or group by a value they aren't shown. `dyrected doctor` lists collections whose personal data a tool can read in full.

  Two changes in behaviour: `ai: { redact: true }` now also hides numbers and other non-text values, and a field only named like an email or phone field (such as `emailSubject`) is masked when its value looks like one.

- Updated dependencies [f6d7e63]
  - @dyrected/core@2.46.0

## 0.10.3

### Patch Changes

- 7b3c435: Say that multi-tenant Cloud projects connect AI tools with a token, not sign-in.
  - @dyrected/core@2.45.0

## 0.10.2

### Patch Changes

- 36f1383: On Dyrected Cloud, the **AI tools** page now leads with the sign-in address and names the project to tick, so no token is needed to connect. Tokens stay below for developer tools that can't sign in. A host turns this on with `mcp.signIn`; self-hosted apps look as before.
- Updated dependencies [36f1383]
  - @dyrected/core@2.44.0

## 0.10.1

### Patch Changes

- fa0edfe: The MCP docs and skill reference now cover turning AI tools on in Dyrected Cloud.
  - @dyrected/core@2.43.1

## 0.10.0

### Minor Changes

- 8e740fc: AI tools can now work with your content over MCP.

  - **Server:** set `mcp: { enabled: true }` and connect Claude, Cursor, Antigravity or any MCP client to `/api/mcp`. Tools read your content, propose changes for review, edit drafts or publish, depending on the token's mode, and always within the creator's own access.
  - **Admin:** new **AI tools** screen for tokens and connection snippets, and an **AI Proposals** queue that shows each change on your real page, now and after, when the content has a preview address, and as text otherwise.
  - **Globals:** accept `audit: true`. An AI tool can only change a collection or global live when it has it.
  - **Doctor:** warns about content tools can't change live or delete, and reports MCP tokens left in public variables.
  - **Knowledge:** a `SETUP_PROMPT_BUILDER` prompt for AI app builders with no terminal, and an MCP reference in the skill.

  MCP is off unless you turn it on. Self-hosted apps only for now.

### Patch Changes

- Updated dependencies [8e740fc]
- Updated dependencies [8e740fc]
  - @dyrected/core@2.42.0

## 0.9.3

### Patch Changes

- e960bc8: Add first-class `defineColorField` (`type: "color"`), expand skill field/rendering guidance, and add `dyrected doctor` modeling checks:

  - Add `ColorField`, `ColorFieldAdmin`, and `defineColorField` in `@dyrected/core` (with hex validation and OpenAPI string schema) and re-export from `@dyrected/sdk`.
  - Add `ColorPicker` (color swatch trigger, native color wheel, preset swatches, hex input, and clear button) in `@dyrected/admin` and map `color` in `field-renderer`, `spreadsheet-layout`, and CLI `type-generator`.
  - Add [color.mdx](apps/docs/content/docs/model-content/fields/color.mdx) and expand `modeling.md` / `frontend.md` skill references to cover all exported `@dyrected/core` field definers and `DyrectedMedia`.
  - Add `dyrected doctor` advice checks `model.color-as-text`, `model.email-as-text`, `model.date-as-text`, and `model.url-as-text`.

- e960bc8: Document `defineIconField` and `DyrectedIcon` in the skill references and add a `dyrected doctor` advice check (`model.icon-as-text`) suggesting `defineIconField` when an `icon` / `iconName` field uses `defineTextField`.
- Updated dependencies [e960bc8]
  - @dyrected/core@2.41.0

## 0.9.2

### Patch Changes

- 54dbec1: Add `admin.previewUrl` and scoped live preview / click-to-edit support for visual globals (headers, footers, navigation, banners, branding) with full backwards compatibility for existing sites:

  - Extend `GlobalConfig.admin` with `previewUrl` and `previewMode?: "postMessage"`.
  - Add optional `global` / `collection` scoping to `useLivePreview`, `useDyPath`, and `DyPathProvider` (React and Vue/Nuxt) so page previews and global previews coexist on the same route without overwriting state or cross-firing click-to-edit events.
  - Mount `LivePreviewPane` and click-to-edit field focus (`NestedEditorProvider`) in `GlobalEditorPage` when `global.admin.previewUrl` is configured.
  - Add CLI `doctor` checks warning when a global sets `previewMode: "token"` or advising against absolute `previewUrl` strings.
  - Update live-preview docs and skill references. Existing sites require no changes.

- 2ebeb99: Clarify when and how to set up live preview and click-to-edit in the Dyrected skill (`references/frontend.md` and `SKILL.md`), covering detail collections with top-level/nested fields, block captions, `searchParams` draft token forwarding, `previewMode`, and verification for every collection with `previewUrl`.
- Updated dependencies [54dbec1]
  - @dyrected/core@2.40.0

## 0.9.1

### Patch Changes

- 9d43019: Upgrade `@dyrected/plugin-notifications` to support branded email HTML, dynamic object formatting, multiple recipients, and `__email_templates` integration:

  - Preserve email-safe HTML layouts (tables, presentation attributes, sanitized inline `style`, and `http`/`https` `<img>` tags) while unwrapping full HTML documents and continuing to strip scripts, styles, event handlers, unsafe URLs, and dangerous CSS.
  - Add zero-eval template filters `{{ doc.data | entries }}`, `{{ doc.data | table }}`, and `{{ doc.data | json }}` for dynamic JSON fields such as form submissions, with HTML-escaped output in HTML/rich modes and non-wrapping key cells in table layouts.
  - Support multiple comma/semicolon/newline-separated or array recipients in `to` for email rules, deduplicated case-insensitively with one delivery log entry per recipient via `runRuleAll()`.
  - Add explicit email `format` modes (`text`, `rich`, `html`, `template`) in both code rules and the Admin Rules editor, stop forcing or converting plain-text email rules to HTML on edit, add starter layout insertion, and add JSON field helper chips.
  - Integrate with Dyrected's `__email_templates` collection (both HTML and external provider templates, including Seamailer `templateId` dispatch and `config.email.send` fallback), declare `__email_templates` read permission, and deduplicate `egress` hosts in plugin permissions.
  - Update the Developer Guide tab and `@dyrected/knowledge` plugin skill reference.

## 0.9.0

### Minor Changes

- f477399: The setup page shows one path in four steps (install, model, check, hand over) and opens only the next one. Developers get a short command and task; the long prompt is for AI app builders. `setupSteps` is exported from `@dyrected/sdk` so other pages can show the same steps.

  The prompt for AI app builders is now a few lines that send the builder to the full guide on docs.dyrected.com. `@dyrected/knowledge` exports it as `SETUP_PROMPT_CLOUD` and `SETUP_PROMPT_SELF_HOSTED`.

### Patch Changes

- 4604eeb: `UrlLinkValue` now types `doc`, the linked document the API adds to an internal link when you read with a `depth` of 1 or more.
- Updated dependencies [4604eeb]
- Updated dependencies [586ad4b]
- Updated dependencies [9515736]
- Updated dependencies [e59406a]
- Updated dependencies [791af26]
- Updated dependencies [704213f]
- Updated dependencies [4604eeb]
  - @dyrected/core@2.38.0

## 0.8.0

### Minor Changes

- b5cf248: `.dyrected/ai-rules.md` is now about 60 lines instead of 1,100: the rules an agent must not break, the commands, and where the detail lives. Run `npx dyrected upgrade`, or `npx dyrected generate:ai-rules`, to replace the long file in an existing project. If you added your own notes to it, move them to `AGENTS.md` first.

  `npx dyrected init` now offers to install the Dyrected skill. With `--yes`, or without a terminal, it prints the command and downloads nothing.

### Patch Changes

- Updated dependencies [5b5c5d2]
- Updated dependencies [74a355d]
- Updated dependencies [4435c83]
- Updated dependencies [57bbd05]
- Updated dependencies [54883aa]
- Updated dependencies [610d155]
- Updated dependencies [0648ad9]
- Updated dependencies [64b9786]
- Updated dependencies [5440a07]
- Updated dependencies [1825920]
  - @dyrected/core@2.37.0

## 0.7.0

### Minor Changes

- 250a5da: Remove the docs runtime split: the `docsRuntimeManifest` export, `getDocsRuntimeEntry`, the `./docs-runtime-manifest.json` subpath, the `DocsRuntime*` types and the `runtime` / `runtimeNotes` recipe fields are gone. Dyrected now has one documentation set.

### Patch Changes

- Updated dependencies [17f58ba]
- Updated dependencies [fc737b4]
  - @dyrected/core@2.35.0

## 0.6.0

### Minor Changes

- a45de74: Read `*_PROJECT_ID` environment variables first with fallback to `*_SITE_ID`, emit `*_PROJECT_ID` and `projectId` in CLI scaffolds, and use the Cloud `/projects` schema sync endpoint with a 404 fallback to `/sites`.

  - `@dyrected/core`: admin-auth provider redirects include both `projectId` and legacy `siteId` query params.
  - `@dyrected/knowledge`: Cloud setup prompts ask for `Project ID` and `Project API key`.
  - `@dyrected/next`: `DyrectedAdmin` reads `NEXT_PUBLIC_DYRECTED_PROJECT_ID` before `NEXT_PUBLIC_DYRECTED_SITE_ID` and forwards `projectId`.
  - `@dyrected/nuxt`: `ModuleOptions` accepts `projectId` (`siteId` alias kept), runtime config reads `NUXT_PUBLIC_DYRECTED_PROJECT_ID` / `DYRECTED_PROJECT_ID` before `*_SITE_ID`, and exposes both `projectId` and `siteId`.
  - `@dyrected/vue`: `DyrectedAdmin` config and `useDyrectedAuth` accept `projectId` alongside `siteId`.
  - `@dyrected/admin`: standalone dev entry reads `VITE_DYRECTED_PROJECT_ID` before `VITE_PROJECT_ID` and `SITE_ID` fallbacks, and setup prompts use `Project ID` / `Project API key`.
  - `dyrected` CLI: `init` templates and instructions write `*_PROJECT_ID` and `projectId`; `sync:schema` and `nav push` post to `/cloud/workspaces/projects/:id/schema/sync` first and fall back to `/sites` on 404.

### Patch Changes

- 0ff26c4: Fix API behavior that silently returned the wrong thing: a leaked credential, a filter that vanished, a global that lost its fields, and seeding that never ran.

  **Security: credentials no longer leak through populated relationships**

  - A relationship to an auth collection (for example a post whose `author` points at `__admins`) returned the author's password hash and lockout fields when read at `depth` 1 or more, even on a public collection. Auth collections are now stripped wherever they are populated. The same helper now backs every place that returns an auth document.
  - Populated documents also respect the **target** collection's `access.read`; see the "Populated relationships follow access rules" changeset.

  **Fixed: a broken `where` returned every document**

  - `where` now accepts the bracket form (`?where[slug][equals]=home`, `where[or][0][...]`, `where[status][in][]=a`) as well as JSON. Anything unreadable returns `400 INVALID_WHERE` instead of being ignored. Conditions on fields that do not exist or cannot be filtered are covered by the "Strict filters" changeset.

  **Changed (breaking): `PATCH /api/globals/:slug` merges**

  - `PATCH` now merges the body into the stored document, so `PATCH { logo }` keeps every other field. Before, SQL databases replaced the whole document and MongoDB merged. `PUT /api/globals/:slug` replaces. In both cases fields the caller cannot write are kept.
  - If an integration relied on `PATCH` replacing, set `patchMode: "replace"` on that global, then move it to `PUT`.
  - `@dyrected/db-mongodb`: `updateGlobal` now replaces the document, like the SQL adapters (it used to merge with `$set`). The core controller and the AI action path now send the merged document, so the API behaves the same on every adapter.
  - New SDK method `replaceGlobal(slug, data)` sends `PUT`; `updateGlobal` is documented as a merge.

  **Fixed: `initialData` and the seed routes**

  - `initialData` (collections and globals) now runs through the normal create/update pipeline: field defaults, `beforeChange` and `afterChange` hooks, password hashing, audit logging, and a workflow collection's `initialState`. Before, it wrote straight to the database, so a hook that generated a `slug` never ran. Per-request access is not checked, because the data comes from your config.
  - `POST /api/collections/:slug/seed` and `POST /api/globals/:slug/seed` are now mounted (the SDK was already calling them and getting `405`). They need `create` (collections) or `update` (globals) access and do nothing once content exists.

  **Fixed: other correctness issues**

  - A unique-constraint violation answers `409` with `{ code: "UNIQUE", field, message }`. The message no longer contains table or constraint names.
  - The first admin's `roles` is stored as a string for a single-value select and as an array for a `hasMany` select. It was always an array, which the admin's select input showed as empty.
  - `@dyrected/storage-cloudinary`: deleting a video or raw file now works. `delete` receives the stored `mimeType` (new optional argument on `StorageAdapter.delete`) and tries the image, video and raw buckets, instead of only looking for images.
  - Uploads read `width`, `height` and `aspectRatio` from the file header when neither storage nor an `ImageService` reports them. EXIF rotation is respected.
  - `@dyrected/db-postgres`: server notices such as "relation already exists, skipping" are silenced by default. A new `postgres` option passes any options through to the underlying client, including your own `onnotice`.
  - The OpenAPI document describes the bracket `where` form, `PUT` on globals and the seed routes. The generated reference no longer labels required SDK and adapter methods "(optional)" just because an argument inside them is optional.

- 0e123da: Reject filters that name a field that cannot be used, and make field-level API errors reach the Admin.

  **Changed (breaking): a filter on an unusable field is a 400**

  - A `where` that names a field that does not exist, or one that cannot be filtered (`admin.filterable: false`, or a `password`, `richText`, `json`, `file` or `join` field), now fails with `400 INVALID_WHERE`, a message naming the field, and `fields: [...]`. Before, the condition was silently dropped, so `where[staus][equals]=live` returned every document. The same applies to each aggregate's `where`, and to filtering a collection with `admin.filterable: false`.
  - To keep an older client working while you fix it, set `strictFilters: false` in `dyrected.config.ts`. Unusable conditions are then dropped as before and listed in an `x-dyrected-ignored-filters` response header. The Admin only builds filters from filterable fields and is not affected.

  **Fixed: field errors from the API never reached the form**

  - `DyrectedError.errors` was always empty: the SDK passed the response's `code` in its place. It is now built from the response (`errors` array, or the single `field` of a `409 UNIQUE`), and the code is available as `error.code`. The Admin already applied `error.errors` to the matching input, so a duplicate `slug` now shows its message next to the `slug` field.
  - `DyrectedError`'s constructor takes `code` as a fourth argument; the third stays the `errors` list.

- 5856826: A related document the reader may not read now stays as its stored ID, instead of becoming `null` or being left out of the list.

  - A single relationship or upload keeps its ID (`author: "per_123"`), with no other data. A `hasMany` list keeps every entry, as an ID where the reader can't read the document, so its length and order match what is stored. This replaces the `null` and shorter-list behavior added by the previous release candidate.
  - Nothing about the related document is revealed: the ID is what the field already stores, and fetching it still needs `access.read`.
  - Joins, and the resolved `url` and `doc` of a `url` field's internal link, are unchanged: unreadable documents are still left out.

- d7af274: Keep the content model private until sign-in, make generated types match what the API returns, and close several small gaps found in a self-hosted review.

  **Changed (breaking): `GET /api/schemas` is trimmed for signed-out callers**

  - A caller who is not signed in now gets only what the admin's sign-in and first-user screens need: `admin.branding`, `admin.strings`, `admin.meta`, `adminAuth`, and the collection that holds the admins, with `partial: true`. Every other collection, field, access rule, workflow and diagnostic needs a signed-in user. The Admin is unaffected: it loads the short version for the login screen and the full one after sign-in.
  - `dyrected generate:types --url ...` now takes `--token` (or `DYRECTED_TOKEN`) and stops with a clear message if it receives the trimmed schema, instead of writing empty types.
  - To keep an older integration working while you give it a token, set `exposeSchemaPublicly: true`. It publishes every field name and access rule, so treat it as a bridge.
  - `SchemaResponse` gains `partial?: boolean`.

  **Changed (breaking): rich text is cleaned when it is saved**

  - `richText` values are sanitized on create and update, through the admin and the REST API. Scripts, `<iframe>`/`<object>` tags, event handlers, `javascript:` URLs and tags outside the field's `features` are removed. Existing documents are cleaned the next time they are saved.
  - Set `sanitize: false` on a field to store its HTML exactly as sent, only when every author is trusted.
  - `@dyrected/core` gains the `xss` dependency and exports `sanitizeRichText`.
  - Field `beforeChange` hooks now also run for fields inside `row` layouts, where they were skipped before.

  **Fixed: generated types**

  - `richText` is typed `string` (it is stored as HTML), not `Record<string, unknown>`.
  - Join fields are included as optional `{ docs, hasNextPage, totalDocs }`.
  - A block that declares `variants` gets a typed `variant`.

  **Added**

  - `minRows` and `maxRows` on array fields. The admin disables Add at the limit, caps bulk add, and reports the limit on the field. Like other field constraints they are checked by the admin form, not the REST API.
  - `x-dyrected-ignored-fields` response header on collection and global `PATCH`/`PUT` when a field was skipped because the caller can't write it. Dyrected now also lists its custom response headers (`x-dyrected-ignored-fields`, `x-dyrected-ignored-filters`, and the rate-limit headers) in `Access-Control-Expose-Headers`, so a browser on another origin can read them.
  - `interpolateUrlPattern` is exported from `@dyrected/core`.
  - Field `beforeChange` and `afterRead` hooks receive `collection`, the slug of the collection or global the document belongs to, so one shared hook can behave differently per collection.
  - `media.restrictTransforms` now does what its docs said. With it on in production, a custom size or format, or an unknown `?key=`, answers `400 TRANSFORM_NOT_ALLOWED` and never reaches the storage backend; registered presets and plain originals still work. It is off by default and has no effect outside production.

  **Fixed**

  - `urlPattern` and `previewUrl` now resolve `{field}`, as the docs showed, as well as `{{field}}` and `:field`. A port number in an absolute pattern (`https://example.com:3000/`) is no longer mistaken for a placeholder.
  - Fields in a `blocks` row resolve to their own block's schema. Two blocks with a field of the same name no longer share the first block's label and type.
  - `useLivePreview` (React and Vue) no longer accepts messages from any origin by default. It trusts the window that framed the page, accepts a full admin URL for `serverURL`, and falls back to the direct parent window when the browser can't say. `"*"` still works if passed explicitly. The new `resolveLivePreviewOrigin` helper is exported from `@dyrected/sdk`.
  - Rate limiting now logs one warning when requests carry forwarding headers that are ignored because `rateLimit.trustProxy` is off, since every visitor then shares one bucket. The abuse-prevention docs explain `trustProxy` and how to exempt your own server's requests.

- 0950352: Make a new self-hosted project safe by default, and stop reporting email that was never sent.

  **New: protect the first admin with a setup token**

  - Set `DYRECTED_SETUP_TOKEN` and `POST /first-user` refuses requests that do not send the same value (`setupToken` in the body, or the `x-dyrected-setup-token` header) with `403 SETUP_TOKEN_INVALID`. While the collection is empty, `GET /init` returns `setupTokenRequired: true` and the admin's setup screen shows a **Setup token** field. The token is never saved on the account.
  - Without a token in production, Dyrected logs one warning the first time the admin checks an empty collection. Behaviour without the variable is unchanged.

  **Fixed: an email that could not be sent was reported as sent**

  - In production with no `email` transport, `invite` returns `emailSent: false` with an `emailError`, and the template **Send Test** returns `400 EMAIL_NOT_CONFIGURED`. The admin's **Send reset link** button now warns instead of showing "Reset link sent".
  - `forgot-password` no longer returns `emailSent` or `emailError` to anyone who is not a signed-in administrator. Those fields were only present for real accounts, so they let an anonymous caller tell which addresses are registered. `PasswordResetResult.emailSent` is now optional in the SDK.

  **Changed: development email stays on your machine**

  - With no `email` configured, outside production, emails are printed to the log with their links instead of being uploaded to an Ethereal inbox. Set `DYRECTED_EMAIL_DEV=ethereal` to get the old preview-inbox behaviour.

  **Changed: the `dyrected init` starter is no longer open**

  - `__admins` is administrator-only for every operation, and only administrators can set `roles`. New accounts default to `editor` (the first account is still made an admin). `media`, `pages` and `posts` are publicly readable and writable only by signed-in users; the `navigation` and `settings` globals are publicly readable and updatable only by signed-in users.
  - The self-hosted `.env.example` no longer points at Dyrected Cloud or lists `ENCRYPTION_KEY`, `DYRECTED_SITE_ID` and `DYRECTED_API_KEY`, which a self-hosted project never reads. `NEXT_PUBLIC_DYRECTED_URL` now includes `/dyrected` for Next. It also documents `DYRECTED_ADMIN_URL`, `DYRECTED_SETUP_TOKEN` and `DYRECTED_EMAIL_DEV`.
  - Existing projects are not changed. If you started from the old starter, add `access` rules to `__admins` and your other collections.
  - At start-up Dyrected now logs one warning listing collections and globals that have no `access` block, and auth collections with no `read` rule. Writing any `access` block silences it for that collection.

  **Fixed: a single-value `roles` field was ignored by access rules**

  - A `select` field named `roles` stores one string, such as `"admin"`. Request hydration and `/me` turned that into an empty list, so `'admin' in user.roles` was false for any account created through the admin's role dropdown. A string `roles` value is now read as `[value]`, the same as an array.

- Updated dependencies [54ab9c8]
- Updated dependencies [9ead7d9]
- Updated dependencies [0ff26c4]
- Updated dependencies [f521443]
- Updated dependencies [f1e9442]
- Updated dependencies [f1e9442]
- Updated dependencies [5e34357]
- Updated dependencies [247802d]
- Updated dependencies [9b6f16e]
- Updated dependencies [0e123da]
- Updated dependencies [5856826]
- Updated dependencies [fe47d47]
- Updated dependencies [eb7ccbd]
- Updated dependencies [2f54d43]
- Updated dependencies [a45de74]
- Updated dependencies [d7af274]
- Updated dependencies [0950352]
- Updated dependencies [547d2c0]
- Updated dependencies [a7f74bc]
  - @dyrected/core@2.27.0

## 0.5.0

### Minor Changes

- 604a872: Operational views and dynamic navigation

  - **Workspaces:** add `defineWorkspace` and `DefineWorkspaceOptions` for standalone operational workspaces, collection placement, groups, ordering (`order`, `position`, `before`, `after`), `addToCollection`, and role-based `access`. Reserved route slugs are validated at config load.
  - **Navigation APIs:** serve `/api/admin/navigation` (compiled tree, pruned per user role) and `/api/admin/navigation/badges` (batched aggregates, invalidated on mutations).
  - **Badges:** support static text badges, aggregate count badges with variants, and per-view badges. Metrics gain `countDistinct` and string-based aggregates, with improved Postgres casting.
  - **Admin:** add an inline navigation customizer with auto-generated slugs, a Lucide icon picker, and permanent view deletion. Pinned items now sit under the dashboard, and preference events no longer dispatch during render.
  - **Database adapters:** add collection database indexes and the aggregate improvements above to the SQLite, MySQL, and Postgres adapters.
  - **CLI:** add `dyrected nav pull` and `dyrected nav push` to sync UI-configured navigation with `dyrected.config.ts`, and keep navigation in sync during `sync:schema`.
  - **SDK:** resolve relative base URLs server-side.
  - **Knowledge:** add KYC review, order fulfillment, and support desk workspace recipes.
  - **Docs:** add the "Workspaces and navigation" guide and remove legacy `list-view-v1` content.

### Patch Changes

- Updated dependencies [604a872]
  - @dyrected/core@2.17.0

## 0.4.3

### Patch Changes

- d96440d: - **OpenAPI & Swagger AI Surface**:
  - Integrated all `/api/ai/*` endpoints into the live OpenAPI 3.0 specification generator (`/api/openapi.json`) and Swagger UI documentation (`/api/docs`).
  - Added full request/response schemas for `/api/ai/chat`, `/api/ai/threads`, `/api/ai/threads/{threadId}`, `/api/ai/threads/{threadId}/messages`, `/api/ai/actions/{actionId}`, `/api/ai/actions/{actionId}/execute`, `/api/ai/actions/{actionId}/reject`, `/api/ai/rag/reindex`, and `/api/ai/rag/search`.
  - Added unit test coverage for AI OpenAPI route definitions in `packages/core/src/__tests__/openapi.test.ts`.

  - **AI Core Prompt Architecture & Safety**:
    - Streamlined `buildDyrectedSystemPrompt` with dual-mode communication (editorial partner by default, developer mode opt-in).
    - Enforced proactive mutation proposals (`proposeCreateDocument`, `proposeUpdateDocument`, `proposeUpdateGlobal`) without asking passive permission for content rewrites.
    - Added automatic provider auto-detection across `OPENAI_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, and `AGENTROUTER_API_KEY`.

  - **Admin Assistant UI & Streaming Enhancements**:
    - Added live animated streaming carets and streaming status banners with instant abort (`stop()`) support.
    - Upgraded `TypingDots` with contextual status states ("Thinking...", "Synthesizing data...", "Drafting response...").
    - Deduplicated tool execution parts and action proposal keys to eliminate React duplicate key warnings.

  - **Comprehensive Documentation Suite (`apps/docs`)**:
    - Added `model-content/configuration/ai.mdx`: Complete guide to configuring AI, setting brand voice directives, and collection prompts.
    - Added `editor-experience/ai-assistant.mdx`: Guide to the embedded Lip Trigger assistant drawer, live diff viewers, and human-in-the-loop proposals.
    - Added `deliver-content/ai-agent-api.mdx`: Programmatic `AIAgent` guide for Server-Sent Events (SSE) streaming and Telegram/WhatsApp webhooks.
    - Added `deliver-content/rest-api/ai-endpoints.mdx`: Complete REST API reference for all AI endpoints.
    - Added `examples-and-recipes/library/chat-to-order-proposal.mdx`: Recipe for parsing unstructured customer chat logs into structured database orders.
    - Added `examples-and-recipes/library/custom-ai-tools.mdx`: Recipe for extending Dyrected AI with custom server-side functions and Zod schemas.
- Updated dependencies [e950c6e]
- Updated dependencies [d96440d]
  - @dyrected/core@2.13.0

## 0.4.2

### Patch Changes

- cdc2abe: Add `expr` expression builder with `expr.ifElse`, concise shorthands (`expr.empty`, `expr.notEmpty`, `expr.equals`), and fluent transforms (`.slugify()`, `.lower()`, `.upper()`, `.trim()`). Improve `dyrected upgrade` CLI command with sanitized environment execution and streamlined manifest updates.
- e601008: - **Digital Asset Management (DAM)**: Added folder hierarchy tree with desktop sticky sidebar and mobile pill carousel, Move to Folder modal, in-place asset replacement, MIME type filter chips, and full-width `MediaLibraryDialog`.
  - **Focal Point & Smart Cropping**: Integrated focal point picker in Media Inspector with automatic CSS `object-position` calculations in `<DyrectedMedia>` and dynamic CDN crop parameters in Cloudinary/API transformations.
  - **Spreadsheet Grid Cell Editors**: Added full in-cell editing for select, multi-select, link, date/datetime, media/image, and relationship pickers.
  - **Action Dialog & Form Engine Parity**: Added async hook support, `setValue(fieldName, value)` sibling mutation support, functional `defaultValue: ({ doc, docs, user }) => ...` serialization/client-evaluation, and unified document context across action dialog modals and collection forms.
  - **Sticky Table Headers & Mobile Scroll Container**: Consolidated table view scrolling into a single unified scroll container with pinned sticky header rows and sticky selection checkbox columns for smooth vertical and horizontal navigation on desktop and mobile.
- Updated dependencies [cdc2abe]
- Updated dependencies [e601008]
  - @dyrected/core@2.12.0

## 0.4.1

### Patch Changes

- 2720377: - Added type-safe `when` declarative condition and expression builder to `@dyrected/sdk` and `@dyrected/core`.
  - Added framework parity for `useDyPath()` and `useDyPathHelper()` in `@dyrected/vue` and auto-imported in `@dyrected/nuxt`.
  - Enhanced CLI `upgrade` command to automatically refresh `.dyrected/ai-rules.md` with the latest canonical rules when upgrading packages.
  - Added Marketing Site Page Builder Architecture, Array Field Object Shape Contract, and Type Synchronization Workflow to `@dyrected/knowledge` prompt templates and AI rules.
  - Added `/docs/[...slug]` legacy catch-all redirect route in documentation.
- Updated dependencies [558341d]
- Updated dependencies [2720377]
  - @dyrected/core@2.10.1

## 0.4.0

### Minor Changes

- a484857: Operational Views: `defineView` / `defineAction` configuration helpers, view-aware admin sidebar and routing, table, kanban, calendar, cards (with multi-image carousels and edge-to-edge covers), and spreadsheet layouts, summary metric stat cards backed by the aggregation engine, an actions runner that resolves declarative mutations (`now()`, `input.*`, `doc.*`) or self-hosted handlers through the lifecycle-hook pipeline, and 4 new recipes in `@dyrected/knowledge`.

### Patch Changes

- Updated dependencies [a484857]
- Updated dependencies [019a890]
  - @dyrected/core@2.9.0

## 0.3.1

### Patch Changes

- 38548a4: - **Detail View Inline Editing (`editable: true`)**: Added interactive inline editing directly within the Detail View screen. Editors can toggle simple fields (such as internal notes, tags, status choices, quantities, and dates) into editable form inputs with single-click save and cancel controls, updating records immediately via the client SDK without navigating away from the detail screen.
  - **Dynamic Badge & Tag Color Palettes (`badgeColors`)**: Introduced the `badgeColors` resolution engine in Admin Detail Views. Supports 20+ named color palettes (`emerald`, `amber`, `rose`, `sky`, `indigo`, `purple`, `violet`, `zinc`, etc.), custom hex codes with automated background tints, raw Tailwind classes, and wildcard (`*`) fallback mappings.
  - **Section Badges and Palette Styling**: Added `badge` and `badgeColor` configuration options to `displaySection()`, allowing section headers to display contextual status or count badges.
  - **Human-Readable Option Resolution**: Enhanced select and radio field presentation in Detail Views to resolve raw value identifiers to their human-readable schema option labels.
  - **Rich Media & Thumbnail Previews**: Upload fields and media relationship documents in Detail Views now render responsive image cards, video players, and file download links instead of raw relationship identifiers.
  - **Star Rating & Color Swatch Displays**: Added visual star rating scales and interactive color swatch previews with hex copy utilities to Detail Views.
  - **Auth Bootstrap & External Token Resolution**: Fixed an issue where incoming redirect tokens (`dyrectedExternalToken`) caused the admin loading splash to hang indefinitely when external auth was not explicitly configured in the schema. Added cookie session support (`__dyrected_token` / `dyrected_token`) and optimistic JWT payload decoding so authenticated dashboards mount instantly without redundant roundtrips.
  - **Detail View Adjacent Record Navigation**: Added subtle Previous and Next record traversal in the Detail View. Includes a top-header stepper (`<` / `>`), a responsive bottom footer bar with previous/next document titles and directional arrows, and keyboard shortcuts (`J` for next, `K` for previous).
  - **Direct Media URL Resolution & Unified `DyrectedMedia`**: Standardized media URL handling across `@dyrected/admin` so that media objects with a populated `url` property use the target URL directly rather than reconstructing fallback paths. Centralized avatar, image, HTML5 video, YouTube/Vimeo embed, audio, and file download renderers into a universal `<DyrectedMedia />` component.
  - **Upload & Image Field Relationship Population (`depth >= 1`)**: Fixed `PopulationService` in `@dyrected/core` to populate `upload` and `image` field types (defaulting to the target upload collection or `media`) when queries specify `depth >= 1`. Added automatic bare-ID media resolution fallback to `<DyrectedMedia />` in `@dyrected/admin` so that media assets display immediately even if received as unpopulated IDs.
  - **Interactive Relationship Badge Links (`DetailRelationshipLink`)**: Relationship and author fields in Detail Views now render interactive linked badges featuring avatar images or initial icons, document titles, and direct navigation links to the target record. If received as an unpopulated ID string, the component automatically resolves the record title and avatar asynchronously.
  - **Tag and Array Badge Rendering**: Array fields, multiSelect lists, and JSON string arrays (such as `Tags: ["insights", "operations"]`) now automatically parse and render individual badge pills with support for `badgeColors` palettes, avoiding raw JSON string outputs.
  - **Comprehensive Detail Reference & Type Definitions**: Added complete JSDoc annotations and automated contract generation in `@dyrected/knowledge` for all 9 Detail View helper functions (`displayField`, `displaySection`, `displayTabs`, `displayTab`, `displayGrid`, `displayRepeat`, `displayComputed`, `displayText`, `displayDivider`, `displayCustom`) and their configuration options.
- Updated dependencies [38548a4]
  - @dyrected/core@2.8.1

## 0.3.0

### Minor Changes

- ### Added
  - **Detail View System**:
    - Added read-only Detail View pages and configurable layout renderers for collections (`/collections/:slug/:id`) and globals (`/globals/:slug`).
    - Added layout configuration helpers in `@dyrected/core`: `defineDetailView`, `defineSection`, `defineFieldCard`, `defineRepeatCard`, `defineTab`, `defineTabs`, `defineComputedCard`, `defineDivider`, `defineInfoText`, and `defineFieldGrid`.
    - Added support for dynamic conditional visibility on detail cards, sections, and tabs using boolean values or JEXL expressions evaluated against `{ doc, user }`.
    - Added type-aware formatters and display variants including currency, percentages, progress bars, star ratings, tags, avatars, color swatches, and relations.
    - Added custom component slot support for detail views in both React and Vue runtimes.

  - **Collection Aggregations System**:
    - Added `POST /api/collections/:slug/aggregate` endpoint to `@dyrected/core` and integrated it into the OpenAPI specification generator.
    - Added collection `aggregate()` method to `@dyrected/sdk`.
    - Implemented database aggregation queries across all adapters: `@dyrected/db-postgres`, `@dyrected/db-mysql` (with `IF()` conditional aggregation), `@dyrected/db-mongodb`, and `@dyrected/db-sqlite`.
    - Added comprehensive security checks and access control gates for collection aggregations.

  - **Knowledge & Documentation Runtime**:
    - Added runtime-aware documentation manifest generator in `@dyrected/knowledge`.
    - Synchronized OpenAPI endpoints, recipes, and LLM reference indexes.

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.8.0

## 0.2.16

### Patch Changes

- cc1a8d3: - Added dark mode SVG logo asset and theme-aware fallback rendering in `admin-shell`
  - Migrated Nuxt example component config access to `useRuntimeConfig`
  - Transitioned default live preview mode to `postMessage` across prompt templates, skills, documentation, and recipes
  - Updated Dyrected configuration, environment integration, and content modeling rules for rich text and tabbed admin layouts
  - Modularized and consolidated prompt generation logic, AI rules, and shared rule templates
  - @dyrected/core@2.7.0

## 0.2.15

### Patch Changes

- 9dc3e10: Improve generated recipe metadata and route recipe links to the new common-patterns docs section.

## 0.2.14

### Patch Changes

- 16592a3: Point package-distributed documentation references at the canonical `/docs` tree

  The docs site no longer maintains a separate `/new-docs` content tree and route. The new authored docs set now lives directly under the canonical `/docs` path, and the knowledge generator, published references, and package JSDoc links were updated to match.

  For `@dyrected/core`, this updates JSDoc `@see` links so generated API references and editor tooling point at the current docs URLs instead of the removed `/new-docs` paths.

  For `@dyrected/knowledge`, this refreshes generated references, prompt artifacts, LLM indexes, and skill outputs so published knowledge bundles link to the canonical docs paths and no longer depend on removed legacy recipe/reference pages.

- ee0e566: Add `definePublishingWorkflow` to map your own role names onto the publishing workflow

  `publishingWorkflow()` hardcoded the role names `editor`, `publisher`, and `admin`, so a project whose roles are named differently (e.g. `writer`, `managing-editor`) got no capabilities and couldn't move documents through the flow.

  `definePublishingWorkflow({ editors, publishers })` builds the same `draft → in review → published` workflow but maps _your_ role values onto its two capability tiers — `editors` may edit and submit, `publishers` may also publish and unpublish. `publishingWorkflow()` is now a shorthand for `definePublishingWorkflow()` with the conventional defaults, so existing usage is unchanged.

  ```ts
  workflow: definePublishingWorkflow({
    editors: ["writer"],
    publishers: ["managing-editor", "admin"],
  });
  ```

- Updated dependencies [a1b867e]
- Updated dependencies [16592a3]
- Updated dependencies [ee0e566]
- Updated dependencies [ee0e566]
- Updated dependencies [b3cccd2]
  - @dyrected/core@2.5.62

## 0.2.13

### Patch Changes

- b4a06ff: Admin: brand accent color, wired page metadata, and list export

  - Add `admin.branding.accentColor` — a second brand color for links, navigation accents, and focus rings (mapped to the `--intelligence` token) alongside `primaryColor`. Branding colors now also apply correctly in dark mode.
  - Wire `admin.meta.titleSuffix` into the browser tab title (it now reflects the current page and updates on navigation) and `admin.branding.favicon` into the page favicon. Both restore the host page's title/icon when the embedded admin unmounts.
  - Add an **Export Selected** bulk action on collection lists (export just the selected rows to CSV), and quote/escape CSV export values per RFC 4180 so values containing commas, quotes, or newlines no longer break columns.

  **Breaking (shipped as patch):** removed the no-op `basename` prop from `AdminUIProps` and the `@dyrected/vue` / `@dyrected/nuxt` wrappers, and stopped the CLI from scaffolding it. The admin routes internally with a hash router, so the panel's location is determined by the route of the page you render it in. If your app passes `basename`, remove it — it had no effect.

- Updated dependencies [b4a06ff]
- Updated dependencies [b9b900b]
- Updated dependencies [b9b900b]
  - @dyrected/core@2.5.61

## 0.2.12

### Patch Changes

- 1c13fc0: Improve dynamic select options, frontend rendering components, and field ergonomics.

  - **Server-side search for dynamic `select`/`multiSelect` options.** The Admin now forwards the editor's typed query to the options resolver as `req.query.search` (debounced) and renders whatever the resolver returns, instead of loading the entire list into the browser and filtering client-side. Push the filter into your query (`where: { name: { contains: search } }`, capped `limit`) so large and growing lists stay fast. Previously-typed results are kept visible while the next page loads.
  - **Cached option resolvers.** `options` objects that set `cacheTTL` (seconds) are now actually cached on the server, keyed by field, query parameters, and requesting user, and reused until the TTL elapses. The value was previously accepted but ignored.
  - **`DyrectedRichText` component** added to `@dyrected/react` and `@dyrected/vue`, re-exported from `@dyrected/next`, and auto-imported in `@dyrected/nuxt`. It renders the HTML string a `richText` field stores.
  - **`DyrectedIcon` is now re-exported from `@dyrected/next`** — Next.js apps no longer need to import it from `@dyrected/react`.
  - **Nuxt renders images with `<NuxtImg>`.** `DyrectedImage` is now registered as an auto-imported component, and both it and the image branch of `DyrectedMedia` use `@nuxt/image`, which the module installs automatically.
  - **`RichTextField` now types its value as `string`** (an HTML string) rather than `Record<string, unknown>`, matching what the editor stores.
  - **`UrlField` value type widened** to `string | UrlLinkValue` to reflect the structured link object it returns.
  - **Number fields accept advisory `min`/`max`**, surfaced to editors and client tooling (not enforced as server-side validation), mirroring `maxLength`.
  - **`defineTab` helper** groups a set of fields under a shared Admin tab label.
  - **Auth collections re-assert `email`/`password` integrity.** A developer-defined `email` field can no longer silently drop the injected `unique`/`required` constraints.
  - **Relationship read depth defaults to `1`** across the REST controllers, matching the SDK.
  - Field type reference contracts now carry per-type descriptions, and the `checkbox`/`group`/`upload`/`radio-group` field docs pages were renamed to `boolean`/`object`/`image`/`radio` to match their helper names.

- Updated dependencies [1c13fc0]
  - @dyrected/core@2.5.60

## 0.2.11

### Patch Changes

- 8e03174: Add type-safe field builder helpers and related updates.

  - Add `defineField`, `defineBlock`, and a dedicated `define<Type>Field` helper for every field type (`defineTextField`, `defineRichTextField`, `defineRelationshipField`, …) to `@dyrected/core`. Each is an identity helper that injects the field `type` and preserves full document-shape inference through `defineCollection`/`defineGlobal`.
  - Add configurable `features` and `headingLevels` to rich-text fields. The Admin rich-text editor now enables only the configured toolbar controls and editor capabilities (disabling a feature also removes its keyboard shortcut and paste handling).
  - Migrate documentation examples, the `dyrected init` scaffold, and the `@dyrected/knowledge` recipes and prompt templates to use the new `define*Field` helpers.
  - Rename the `JWT_SECRET` environment variable to `DYRECTED_JWT_SECRET` — update your `.env` accordingly.
  - Filter unpublished documents out of public read responses.

- Updated dependencies [8e03174]
  - @dyrected/core@2.5.57

## 0.2.10

### Patch Changes

- 8e391a5: Document block variants and expand the generated field reference. Adds `Block`/`BlockVariant` guidance (presentation variants, switching behaviour, defaults, admin/preview) and generates the full field-type contract set — `TypedField`, `FieldBase`, every per-type field alias, the admin option types, and the dynamic-options and character/word-limit config types — into the knowledge reference.
- Updated dependencies [8e391a5]
  - @dyrected/core@2.5.53

## 0.2.9

### Patch Changes

- ea1d99d: AI knowledge for generating new Dyrected sites, not only migrating existing ones.
  - New content-modeling rules: greenfield site generation, content coherence, deterministic seed relationships, initial-data seeding mechanics (globals seed on any read; collections seed only on an unfiltered list read), the icon field, config authoring (keep block/field arrays inline to preserve literal types; module splitting), and adapter/deployment-target selection (file SQLite and local storage are not serverless-safe).
  - New frontend-integration rules: link/URL field resolution, site chrome via globals with safe fallbacks, and live preview / click-to-edit.
  - New `generate-site.md` template: a staged, plain-language, greenfield counterpart to `generate-cms.md`, wired through the generator and exported as `GENERATE_SITE_PROMPT`.
  - Every new rule section links to the relevant docs page, and each rule instructs the assistant technically while forbidding technical language in replies to the user.

- Updated dependencies [ea1d99d]
- Updated dependencies [ea1d99d]
  - @dyrected/core@2.5.52

## 0.2.8

### Patch Changes

- fb76591: Add Page Routing Rule for frontend integration guidelines in AI Rules template.

## 0.2.7

### Patch Changes

- 03acdb6: Update AI templates, generated rules, and re-compile auto-generated markdown documentation files across apps and specs.
  - @dyrected/core@2.5.49

## 0.2.6

### Patch Changes

- Modularize content-modeling and frontend-integration rules into distinct shared source files and update the setup prompts.

## 0.2.5

### Patch Changes

- 676ba83: Add llms.txt index URL to generate-cms prompt so the AI fetches the full documentation index before navigating individual pages
- Updated dependencies [7cdfb01]
  - @dyrected/core@2.5.48

## 0.2.4

### Patch Changes

- Expose the generated CMS setup prompt as `GENERATE_CMS_PROMPT`.

## 0.2.3

### Patch Changes

- 8f9d96d: feat(admin): fix admin panel type safety, lint warnings, and external auth flow integration

  Refactored the admin panel and core SDK interfaces to eliminate compiler errors and ESLint warnings (such as `any` usage, index signature mismatches, and regex escapes). This ensures full compatibility with the updated schema and SDK type definitions, allowing all 20 monorepo packages to build successfully.

  Detailed Changes:
  1. `@dyrected/admin` TypeScript & ESLint Fixes
     - components/media/media-library-dialog.tsx:
       - Replaced `any` in `MediaLibraryDialogProps` (`selectedValues`, `onSelect`, `onConfirm`) with proper typed interfaces (`string | Record<string, unknown>`).
       - Imported `Media` type from `@dyrected/sdk` and typed `selectedItem` state as `(Media & { id?: string }) | null` to resolve missing property compilation errors.
       - Cleaned up regex useless-escape warnings (`no-useless-escape`) in YouTube link detection pattern by removing backslashes on `&` and `?`.
       - Added type assertion to `client.collection(collection).upload(...)` returns and mapped list item elements in loop to define `mimeType?: string`.
       - Restored the original select-to-confirm highlight click logic in single-select mode.
     - pages/collections/edit-page.tsx:
       - Cast `client!.collection(slug!).findOne(id!)` return values to `Promise<Record<string, any> | null>` to resolve property accesses on `unknown`.
       - Replaced `schema.label` fallback checks with the new `schema.labels?.singular` / `schema.labels?.plural` structures.
       - Replaced generic `any` usage in collection schema iteration callbacks with `{ name?: string }` maps.
     - components/forms/field-renderer.tsx:
       - Cast `schema.admin` to resolve union-field layout property checking.
       - Renamed imported type `UrlField` to `UrlFieldSchema` to resolve naming collisions with `UrlFieldComponent`.
     - components/forms/fields/radio-field.tsx:
       - Correctly typed `RadioFieldProps` and cast the `RadioGroup` value to a string.
     - components/forms/fields/media-picker.tsx:
       - Added clean casting of file upload responses to `CachedMedia` type to satisfy the state updater.
  2. Auth, Core, and Router Integration
     - specs/external-admin-auth-door.md & specs/admin-auth.test.ts:
       - Outlined, specified, and integrated the OIDC/Cloud provider handoff, callback, and JIT provisioning authorization contract.
     - packages/core/src/types/admin-auth.ts & packages/core/src/types/documents.ts:
       - Defined schema shapes, request parameters, and controllers for JWT-scoped identity handoff.
     - packages/admin/src/providers/dyrected-context.ts:
       - Extracted provider states into a centralized context to decouple core workspace bindings.
  3. Documentation & Schema Sync
     - Updated MDX docs (`apps/docs/content/docs/*`) to reflect database, storage, and field-rendering layouts.
     - Synchronized knowledge base inventories (`packages/knowledge/generated/*`) and LLM mappings to index new API parameters.

- Updated dependencies [8f9d96d]
  - @dyrected/core@2.5.41

## 0.2.2

### Patch Changes

- d5aa016: fix docs and global seeding
- Updated dependencies [d5aa016]
  - @dyrected/core@2.5.40

## 0.2.1

### Patch Changes

- 0b13e96: feat: add customizable field widths to collection edit layouts and unify list page view settings
  - Added customizable field widths (25%, 33%, 50%, 66%, 75%, 100%) to edit forms, enabling side-by-side field positioning.
  - Expanded the layout preferences API and SDK client to handle generic LayoutItem objects (`Array<{ name: string; width?: string }>`).
  - Consolidated the list view mode selector and column configure popovers into a unified "View Settings" panel.
  - Enabled column visibility toggles (checklists) directly inside the new unified view settings popover, syncing visible columns with the data table.

- Updated dependencies [0b13e96]
  - @dyrected/core@2.5.37

## 0.2.0

### Minor Changes

- 9fcf1e2: @dyrected/knowledge — minor

  Add @dyrected/knowledge package: compiled recipe library with behavioral tests, intent-indexed search, and a content generator that produces hybrid documentation pages (authored prose + generated TypeScript contracts in marked regions). Includes auto-slug, cross-field validation, dependent dropdown, owner-scoped access, role-based access, editorial workflow, page builder, upload collection, relationship/join, safe field rename, and conditional admin field recipes.

  @dyrected/core — patch

  Expand public type exports (CollectionConfig, GlobalConfig, Field, UploadConfig, workflow types) and extend the OpenAPI generator to include all auth, workflow, schema, and dynamic-option routes.

  @dyrected/sdk — patch

  Remove internal setup-prompt utility (superseded by CLI). Expand public API surface with fluent collection/global builders, authentication helpers, and complete TypeScript generics.

  dyrected — minor

  Add generate-ai-rules command. Extend init with framework/adapter detection. Add type generator and config templates.

  @dyrected/db-postgres, @dyrected/db-mongodb — patch

  Align adapter implementations with updated DatabaseAdapter contract (transactions, typed return shapes, ReadonlyDatabaseAdapter).

  @dyrected/docs — patch

  Rewrite reference, adapter, recipe, and guide pages as hybrid documents: authored mental models and examples preserved, TypeScript contracts generated into marked regions. Fix MDX region markers from HTML comments to JSX comments ({/\* \*/}) so fumadocs can compile them. Add check-contract.mjs validation: required heading manifests, authored word-count floor, and marker integrity checks.

  skills/dyrected — patch

  Restore full SKILL.md with schema migration procedure, access-control principles, intent-to-pattern table, and generated field/recipe inventories.

### Patch Changes

- Updated dependencies [9fcf1e2]
  - @dyrected/core@2.5.32
