# Self-Hosted Hardening & Starter Correctness Specification

**Document Version:** 0.1.0 (Draft)
**Status:** Proposed
**Source:** External feedback, `DYRECTED-ISSUES.md` (4 Dec 2026, against 2.26.0, self-hosted Next.js + Postgres + Cloudinary)
**Scope:** `@dyrected/core` (auth controller, collection/global controllers, email service, router, rate limit), `@dyrected/cli` (init templates), `@dyrected/next`, `@dyrected/react`, `@dyrected/admin`, `@dyrected/storage-cloudinary`, `@dyrected/db-postgres`, `@dyrected/sdk`, `apps/docs`

---

## 1. Context

An external developer audited the published 2.26.0 packages and reported 13 groups of issues. Every claim was re-checked against this repo (`main` + `feat/admin-multitenancy` working tree) on 2026-12-13. Three outcomes are possible for each claim:

- **Bug**: the code does something it should not. Fix it.
- **By design, docs gap**: the behavior is intentional and documented (or should be), but the starter or docs let the reader walk into it. Fix the starter or docs, and optionally add a safer opt-in.
- **Reporter error / not applicable**: the claim does not hold for the code as shipped.

"Verified" below means the code path was read in this repo. Nothing has been run yet. The reporter's own reproductions are not re-run; each fix must ship with a failing-first test (see §6).

## 2. Verdict table

| # | Claim | Verdict | Evidence in repo |
|---|---|---|---|
| 1a | `forgot-password` returns reset `token` + `resetUrl` to anonymous callers when `sendEmail:false` | **Bug (critical, account takeover)** | `auth.controller.ts` `forgotPassword`: route is unauthenticated (`router.ts:1390`, and dynamic path `router.ts:1875`); response spreads `{ token, resetUrl }` whenever `body.sendEmail === false`. |
| 1b | Caller chooses the origin of `resetUrl` / `inviteUrl` | **Bug (high, token phishing)** | `utils/admin-url.ts` `resolveActionUrl` does `new URL(customUrl, c.req.url)`, which accepts any absolute URL. Used by `forgotPassword` and `invite`. |
| 2 | Collections open to anonymous users unless `access` set | **By design, documented** | `access-control.ts` `resolveCollectionAccess` returns `allowed: true` when the rule is `undefined`. Docs: *"Access is open by default"* (`access-control/collections.mdx`, "Default access"). **Remaining problem:** the starter writes no rules, and `__admins` is a reserved auth collection that is readable anonymously if the starter leaves it open. **Verified:** `init.ts` (≈745) generates `__admins` with no `access` block, and core adds no default for it, so it is anonymously readable (the reporter's repro matches). |
| 3 | `first-user` open until claimed | **By design, partly documented** | `registerFirstUser` only checks `total > 0`. The docs tell the reader to create the first admin themselves (`hand-off-to-editors.mdx`) but not that the window is a takeover risk. Add an opt-in setup token, and a docs warning. |
| 4 | Missing email transport reports success in production | **Bug (medium)** | `email.service.ts` `sendEmail` falls through to `return { success: true }` when `config.email` is unset and `NODE_ENV === 'production'`. Callers set `emailSent = true`. |
| 5 | Any signed-in user can invite with `roles: 'admin'` | **Bug (critical, privilege escalation)** | `router.ts:1392` registers `invite` with `requireAuth` only. `AuthController.invite` merges `body.data` and top-level fields into `buildPendingInviteData` / `db.update` with no collection `create` access check and no field-level `access.create`. |
| 6 | Password hash in `__admins` update response | **Bug (high)** | `collection.controller.ts` `performUpdate` ends with `return c.json(accessibleDoc)` (≈line 1226) and never calls `sanitizeDoc`. Create (≈549), reads, trash and restore do. |
| 7 | Ethereal used in dev when no `email` configured | **By design, but surprising** | `email.service.ts` `getDevSend` creates an Ethereal account and logs its credentials. Reset tokens and addresses leave the machine without opt-in. Make it opt-in. |
| 8 | `.env.example` wrong for self-hosted | **Bug (starter)** | `cli/src/utils/config-templates.ts` `buildEnvTemplate`: self-hosted branch writes `DYRECTED_URL=https://cloud.dyrected.com`, `ENCRYPTION_KEY`, `DYRECTED_SITE_ID`, and `NEXT_PUBLIC_DYRECTED_URL=http://localhost:3000` without `/dyrected`. Cloud variables belong to the cloud branch only. Whether `ENCRYPTION_KEY` and the API key are read anywhere must be re-grepped before removal (§4.8). |
| 9 | `getDyrectedClient()` unusable server-side; env precedence | **Bug (precedence) + feature gap (in-process client)** | `next/src/server.ts` reads `NEXT_PUBLIC_DYRECTED_URL \|\| DYRECTED_URL`, while its comment says `DYRECTED_URL` is read. No in-process client is shipped. |
| 10 | Rate limiter pools all in-process requests | **Verified bug** | `network.ts` `resolveClientIp` falls back to `"127.0.0.1"` when no IP header is present, so every in-process `app.request` shares one bucket (`rate-limit.ts` keys on that IP). Worse: with `trustProxy` off and no CDN header (`cf-connecting-ip`, `x-real-ip`, …), all real traffic also lands in the `127.0.0.1` bucket. Fix in §4.5. |
| 11 | `afterChange` does not run on Publish | **Verified: by design, docs gap** | `CollectionController.transition` calls only `transitionWorkflow`, which runs `beforeTransition` / `afterTransition` and dispatches lifecycle events. Collection `afterChange` is never called on publish/unpublish. Document `afterTransition` as the publish hook (§4.8). Optional: a `revalidate` helper for Next. |
| 12 | Missing `"use client"`; admin pulled into public pages | **Bug (packaging)** | `grep "use client"` finds it only in `next/src/admin.tsx`. None of `react`, `admin`, `next` set `sideEffects`. `react/src/index.ts` re-exports admin-facing hooks. |
| 13a | Rich text stored unsanitized | **Feature gap (security)** | No sanitizer in the rich-text field path. Add save-time sanitization limited to the field's `features`. |
| 13b | Cloudinary delete misses non-images | **Bug** | `storage-cloudinary/src` line ≈76: `uploader.destroy(args.filename)` with no `resource_type`. |
| 13c | `media.restrictTransforms` does nothing | **Confirmed dead option** | Only referenced in `types/app-config.ts`. Implement or remove from types. |
| 13d | `imageSizes` has no image service for Cloudinary | **Feature gap** | Documented requirement, no adapter ships one. |
| 13e | `initialData` skips hooks / only seeds on unfiltered list | **Bug, per maintainer decision** | Seeding (`collection.controller.ts` ≈339–353, and the global equivalent) calls `db.create` directly, so field hooks, access rules and workflow state are skipped. Maintainer direction: `initialData` must run the normal create pipeline. See §4.7. |
| 13f | SDK `/seed` returns 405 | **Bug** | SDK calls `/api/collections/:c/seed` and `/api/globals/:g/seed`. Controllers define `seed()` (`collection.controller.ts:2909`, `global.controller.ts:288`), but `router.ts` has no `seed` reference. Not mounted. (Reporter wrote `/seed`; the real paths are the two above.) |
| 13g | Editor `PATCH` of protected fields returns 200 | **Design question** | Keep silent drop, but return the dropped field names (non-breaking). |
| 13h | Uploaded images have `width`/`height` null | **Bug when no image service** | `media.controller.ts` ≈104 falls back to `imageMetadata`, which is empty without an `ImageService`. Add a dimension probe. |
| 13i | Postgres `NOTICE` noise | **Bug (minor)** | `db-postgres`: `postgres(this.config.url)` with no options. |
| 13j | Bracket `where[...]` silently ignored | **Bug (data-exposure class)** | `collection.controller.ts` ≈230: `JSON.parse` failure falls through with `where = undefined`. Bracket form is never parsed. |
| 13k | `urlPattern: '/blog/{slug}'` in docs does not resolve | **Docs/type mismatch** | `types/schema-config.ts` ≈599 and `preview-url-token-mode.mdx` say `{slug}`; `population.service.ts` ≈197 resolves `{{field}}`, `:field`, or Jexl. Make the resolver accept the documented form. |
| 13l | Generated types omit block `variant`/`id`; richText typed as object; `join` fields missing | **Verified bug (typegen)** | `cli/src/utils/type-generator.ts`: `richText` maps to `Record<string, unknown>` (≈319); `join` fields are skipped (≈221, ≈384); block types emit only `blockType` plus fields (≈359), never `id` or `variant`. |
| 13m | Arrays lack `minRows`/`maxRows` | **Feature gap** | Absent from `types`. |
| 13n | `GET /api/schemas` public | **By design (login branding), tighten** | Return a minimal shape to anonymous callers. |
| 13o | Stack traces in error responses | **Reporter observed in dev only; not a bug** | `app.ts:249`: `stack` only when `NODE_ENV === 'development'`. Add a regression test; no code change. |
| 13p | `unique` violation returns raw DB error | **Bug (UX)** | Map adapter duplicate-key errors to a field-level 409/422. |
| 13q | `useLivePreview` accepts any origin by default | **Bug (security default)** | `react/src/hooks/useLivePreview.ts:31`: `options.serverURL \|\| '*'`. |
| 13r | `first-user` stores `roles` as array, select stores string | **Inconsistency** | `registerFirstUser`: `roles: [initialRole]`. Normalize to the field's shape. |
| 13s | Block field labels collide across blocks | **Verified bug (admin)** | `admin/src/controllers/form.ts` `findFieldSchema` (≈177): for a `blocks` field it flattens every block's fields into one list and `.find`s by name, ignoring the row index and `blockType`. The first block that declares `image` wins for all of them. Fix: when the path has a numeric segment, read that row's `blockType` from form values and search only that block. |
| 13t | `PATCH` on a global replaces the document | **Bug (data loss)** | `global.controller.ts` `update` writes only `data` derived from the body; `postgres` `updateGlobal` replaces the stored value. |
| 13u | Draft preview unreadable anonymously | **Docs gap** | Document the postMessage-from-not-found pattern. |

Not from the report but needed: the `.env.example` and starter `access` problems share one fix (§4.2, §4.8).

## 3. Goals & Non-Goals

**Goals**
1. Close the three exploitable auth holes (1a, 1b, 5) and the credential leak (6) in one patch release.
2. A fresh `dyrected init` self-hosted project is safe by default and its `.env.example` only lists variables the code reads.
3. Remove silent failure modes: missing email transport, ignored `where`, unmounted `seed`, dead config options.
4. Fix docs where they promise behavior the code does not have (`urlPattern`) or omit a risk (first-user window, open default access).

**Non-Goals**
- Changing the documented "open by default" access model for user collections (2). Existing apps depend on it. The change is in the starter and in warnings.
- Replacing the rich-text storage format.
- A new rate-limit algorithm.

## 4. Design

### 4.1 Auth endpoints (issues 1a, 1b, 5, 3, 4)

**Reset token disclosure.** *(Implemented, Phase 1.)* `forgotPassword` returns `token` / `resetUrl` only to a signed-in **administrator** (decided with the maintainer: admins only, not "anyone with `update` access"). Admin means `isUserAdmin` against the collection the caller signed in from, so a `__admins` admin can request a token for a `customers` account. Any other caller who sends `sendEmail: false` gets `403 ADMIN_REQUIRED`, whether or not the email exists, instead of the originally proposed generic 200: a silent 200 with no token would leave SDK users of `createPasswordResetToken()` debugging an empty string. Requests without `sendEmail: false` are unchanged for everyone. The only in-repo callers are the SDK's `createPasswordResetToken` and `createInviteToken`; the admin UI never sets `sendEmail: false` on `forgot-password`.

**Allow-listed action URLs.** *(Implemented, Phase 1.)* `resolveActionUrl` takes `{ requested, configured, allowedOrigins }`. A `requested` URL (from the body) must be `http(s)` and its origin must be in: the request origin, `config.admin.adminUrl`, `DYRECTED_ADMIN_URL`, `config.admin.siteUrl`, `config.cors.origins` (the front ends already trusted to call the API; a `"*"` entry is ignored), and the collection's new `auth.allowedActionOrigins`. Relative values resolve against the request URL. A disallowed or malformed value throws `InvalidActionUrlError` → `400 INVALID_ACTION_URL`, and the check runs **before** the account lookup so the response does not reveal whether the email exists. `auth.urls.*` from config is trusted. Known limit: the request origin comes from the incoming URL, so a deployment that forwards arbitrary `Host` headers can still be talked into its own forged host; set `admin.adminUrl` and front the app with a proxy that only forwards known hosts.

**Invite privilege escalation.** *(Implemented, Phase 1.)* `invite` now:

1. Drops `id`, `email`, `password`, `salt`, `hash`, `invitedAt`, token and lockout keys from the body (`INVITE_PROTECTED_KEYS`).
2. Runs the collection's `access.create` rule with the invite data. Denied → `403 ACCESS_DENIED`, before it can reveal whether the account exists.
3. Runs `applyFieldWriteAccess` with `operation: 'create'` on the data, so field-level `access.create` on `roles`/`status` applies. Fields the caller may not write are dropped silently, like a normal create.
4. For an existing pending account, runs the `update` rule and `operation: 'update'` instead.

Remaining gap, closed by §4.2 (Phase 2): a collection with **no** `access` rules is still open, so on such a collection any signed-in user can still invite with `roles: 'admin'`. The starter's `__admins` must ship with `roles` write access limited to admins.

**First-user window.** *(Implemented, Phase 2.)* Add `DYRECTED_SETUP_TOKEN`. When set, `GET /init` still reports "no users yet" but `POST /first-user` requires header `x-dyrected-setup-token` or body `setupToken` to match (constant-time compare). When unset and `NODE_ENV === 'production'`, log one warning (implemented as once per process, the first time `init` reports an empty collection, so it does not need a database query at boot). Mismatch returns `403 SETUP_TOKEN_INVALID`; the token is stripped from the body before the account is created. The admin first-user screen shows a token field only when `init` reports `setupTokenRequired: true`.

**Silent email success.** *(Implemented, Phase 2.)* `sendEmail` returns `{ success: false, reason: 'not-configured' }` when no transport exists in production. `forgotPassword` / `invite` set `emailSent: false` with `emailError: 'Email is not configured'`. The admin invite dialog already shows a warning and the copyable link for `emailSent === false`; the admin's "Send reset link" button was updated to warn instead of always toasting success, and the template **Send Test** route returns `400 EMAIL_NOT_CONFIGURED`.

*Found while implementing:* `forgot-password` returned `emailSent` only when the account existed, so any anonymous caller could tell registered addresses from unregistered ones, contradicting the docs. `emailSent` and `emailError` are now returned only to a signed-in administrator, and `PasswordResetResult.emailSent` is optional in the SDK.

### 4.2 Starter and default access (issue 2)

*(Implemented, Phase 2.)* Deviations from the list below: rules are Jexl strings, so the starter is portable to Cloud; `__admins` is administrator-only for all four operations rather than "self or admin" (the Jexl context has no reliable `id` for list reads, and editors can still change their own password through `change-password`); the starter's `roles` default changes from `admin` to `editor` so a dropped role never becomes an admin; the startup warning is `warnAboutOpenAccess` in `createDyrectedApp`, deduplicated per distinct report, and treats any `access` block as a decision (auth collections must also set `read`).

*Found while implementing (core bug, fixed):* a `select` field named `roles` stores a string, and both request hydration and `/me` turned a string into `[]`, so `'admin' in user.roles` was false for accounts created through the role dropdown. `resolveUserRoles` now normalizes string, array and singular `role`. Without this the starter's own rules would have locked such administrators out.

- `init` writes `access` on `__admins`: `read`/`update`: self or admin; `create`/`delete`: admin; `roles` and `status` fields `access.create/update: admin`.
- Starter content collections and globals get `read: true`, writes `authenticated`, as an explicit, visible block, so the reader sees where to loosen it.
- At startup (non-production too), log one warning listing collections with no `access` and `auth: true` collections whose `read` is open. Silence with `access: { read: true }` written explicitly.
- Docs: move the "Access is open by default" warning to getting-started, and add it to the generated `ai-rules.md`.

### 4.3 Credential stripping (issue 6)

*(Implemented, Phase 1.)* The leak was wider than reported: create (JSON and upload), update, workflow transition and single-record action responses all skipped `sanitizeDoc`. All now go through it, and it also strips `hash` and `lockedUntil`. Still open: a password hash inside a **populated relationship** to an auth collection (e.g. `author` → `__admins` at depth > 0) is not stripped by `PopulationService`. Verify and fix as part of Phase 3.

### 4.4 Email in development (issue 7)

*(Implemented, Phase 2.)* Default to a console transport that prints `to`, `subject`, and every link in the message. Ethereal becomes opt-in via `DYRECTED_EMAIL_DEV=ethereal` only (a config option was dropped: `config.email` already means a real transport). Without `nodemailer` the opt-in falls back to the console.

### 4.5 Self-hosted env and clients (issues 8, 9, 10)

- *(Implemented, Phase 2; clients and rate limit remain for Phase 4.)* `buildEnvTemplate` self-hosted branch emits only variables the code reads. Verified by grep: `ENCRYPTION_KEY` is read nowhere in `packages/*`; `DYRECTED_SITE_ID` / `DYRECTED_API_KEY` are read only by the Cloud paths (CLI sync, Nuxt public config, Next client). Next needs the `/dyrected` mount path in `NEXT_PUBLIC_DYRECTED_URL`, but Nuxt appends it itself, so the Nuxt template carries the origin only. Docs that listed `ENCRYPTION_KEY` as required (`installation.mdx`, the Nuxt guide) were corrected. Original text: `DATABASE_URL`, `DYRECTED_JWT_SECRET`, storage keys, optional `DYRECTED_ADMIN_URL`, `CRON_SECRET`, and `NEXT_PUBLIC_DYRECTED_URL=http://localhost:3000/dyrected`. Before removing `ENCRYPTION_KEY`, `DYRECTED_SITE_ID`, `DYRECTED_API_KEY`, grep every package (including `dyrected-pro`) and the docs. Keep any that are read.
- `getDyrectedClient()`: precedence becomes `DYRECTED_URL` (server) → `NEXT_PUBLIC_DYRECTED_URL`; fix the comment; append the mount path when the value has no path.
- New `getLocalClient(config)` in `@dyrected/next` (server-only): `createClient({ baseUrl, fetch: (u, i) => app.request(u, i) })`, memoized. Documented as the way to read content in Server Components and during `next build`.
- Rate limit: `app.request` calls with no client IP skip the limiter (the IP is `unknown`/empty). Document `rateLimit.skip` for the rest.

### 4.6 Packaging (issue 12)

- Add `"use client"` to every client entry in `@dyrected/react`; split `@dyrected/react/site` (Blocks, `useDyPath`, `useLivePreview`, `DyrectedImage`, `DyrectedRichText`) with no admin imports.
- Set `"sideEffects": false` in `react`, `admin`, `next`, and CSS entries listed explicitly.
- Split `@dyrected/next` into server (`/server`) and client entry points; keep the root export working with a deprecation note.
- Acceptance: a page importing only `@dyrected/react/site` does not pull `@dyrected/admin` (check with the bundle analyzer in CI).

### 4.7 Data-integrity and API correctness

- **Global `PATCH`** merges the body into the stored document (shallow, top-level fields). `PUT` replaces. Update the SDK and the admin form (the admin sends the full document, so it is unaffected). Breaking for anyone relying on replace-by-PATCH; call out in the changelog.
  *(Implemented, Phase 3.)* The adapters disagreed: SQL replaced, MongoDB merged with `$set`. The adapter contract says "create or replace", so the controller now decides: `PATCH` stores `{ ...stored, ...body }`, `PUT` (or `patchMode: "replace"` on the global) stores the body, and fields the caller cannot write are carried over in replace mode. MongoDB now replaces (`replaceOne`), and the AI `updateGlobal` action merges before writing, since it proposes partial data. Added `GlobalConfig.patchMode`, a `PUT` route (static and dynamic-schema), SDK `replaceGlobal`, and a contract assertion that a second `updateGlobal` replaces. Only SQLite ran the contract here; Mongo, MySQL and Postgres were not run.
- **`where` parsing.** Accept JSON and the qs bracket form (`where[slug][equals]=x`). Anything unparseable returns `400 INVALID_WHERE`. Never fall through to "no filter".
  *(Implemented, Phase 3.)* `utils/request-where.ts`. Bracket form supports nested and indexed `or`/`and`, `[]` lists, and comma lists for `in`; `exists` and ordering operators are typed, everything else stays a string. Rejects mixed spellings, repeated `where`, prototype keys, depth over 8 and over 200 conditions. *(Resolved, Phase 4.)* `sanitizeWhereClause` used to drop conditions on unknown or non-filterable fields silently, so a typo'd field returned every document. `analyzeWhereClause` now reports what it removed. List and aggregate requests answer `400 INVALID_WHERE` with the field names unless `strictFilters: false`, which restores dropping and adds an `x-dyrected-ignored-filters` header. Checked who sends filters first: the admin guards its queries with `hasField` and its filter builder offers only filterable fields, so it is unaffected. One existing test asserted the old stripping on aggregates; it now asserts both modes.
- **Seed routes.** Mount `POST /api/collections/:slug/seed` and `POST /api/globals/:slug/seed` in the static router and the dynamic-schema path, with `create` access. Add an SDK integration test.
  *(Implemented, Phase 3.)* Collections need `create` access on every row, globals need `update`. The SDK was already calling these (so it hit the 405). The SDK test mocks `fetch`; the full round trip is covered in core.
- **Unique violations.** Map duplicate-key errors from all four adapters to `409 { field, code: 'UNIQUE', message }`. The admin shows it on the field. Add the collection slug to field-hook args.
  *(Partly implemented, Phase 3.)* All four adapters already threw `DuplicateKeyError` (409); the response body carried only the raw database message. `app.onError` now returns `{ code: "UNIQUE", field?, message }` with a message that names no tables or constraints, and no value. *(Admin side resolved, Phase 4.)* The admin already applied `error.errors` to the matching input (`form-engine.tsx`, with a test), so no admin change was needed. The broken link was the SDK: `DyrectedError.errors` was never filled, and the response `code` was passed in its place. It now builds `errors` from the body and exposes `code`. **Not done:** the collection slug is not added to field-hook args. MySQL's `field` may be an index name, not a field name.
- **`initialData` runs the real create pipeline** (field hooks such as slug generation, `beforeChange`/`afterChange`, validation), using a system actor for access, and still only seeds an empty, unfiltered collection. Seeded rows in a workflow collection start in `initialState`. Same for globals.
  *(Implemented, Phase 3, except validation.)* `CollectionController.seedDocuments` and `GlobalController.seedGlobal` run defaults, money normalisation, workflow init, password hashing, field and collection `beforeChange`, `beforeCommit`, audit and `afterChange`. The seed route uses the same path after an access check. Required-field validation is not part of the create pipeline today, so it does not run here either.
- **Rich text.** Sanitize on save, allow-listing tags from the field's `features`. Strip `javascript:` links and event attributes. Also sanitize in `DyrectedRichText`.
- **First-user role shape.** Write `roles` in the shape of the collection's `roles` field (`hasMany` → array, otherwise string).
  *(Implemented, Phase 3.)* Note an auth collection with no `roles` field gets a single-value select injected by `normalizeConfig`, so that case is a string too.
- **Cloudinary.** Infer `resource_type` from the stored MIME type on delete; fall back to trying `image`, `video`, `raw`.
  *(Implemented, Phase 3.)* `StorageAdapter.delete` gained an optional `mimeType`, which the media controller now passes. PDFs are treated as images and audio as video, matching what `resource_type: "auto"` does on upload (not checked against a live Cloudinary account; the tests mock `destroy`).
- **Dimensions.** Read width/height on upload with `image-size` when no `ImageService` is configured.
  *(Implemented, Phase 3.)* `image-size` ^2 added to `@dyrected/core`. EXIF orientations 5–8 swap width and height. Applied to both upload and replace.
- **`restrictTransforms`.** Implement (reject unregistered transform keys in production) or remove from types. Recommendation: implement.
- **Postgres notices.** Pass `onnotice: () => {}` by default; accept `postgres?: Options` passthrough in the adapter config.
  *(Implemented, Phase 3.)* Applied to both the main client and the temporary "create database" client. Not run against a real server.

#### Found while implementing Phase 3

- **Fixed: populated relationships leaked password hashes.** Verified with a failing test first: `posts.author → __admins` at `depth=1` returned `password`, `loginAttempts`, `lockUntil` and the rest, on a public-read collection. `PopulationService` now strips auth secrets from every populated document (`utils/auth-secrets.ts`, shared with `sanitizeDoc` and the auth controller's `sanitizeUser`, which previously missed `salt`, `hash` and the reset fields). This closes the "Not verified" item from §4.3.
- **Resolved in Phase 4: populated relationships ignore the target collection's `access.read`.** *(Implemented, Phase 4: a denied related document stays as its bare ID; field-level read rules and row-level constraints apply; joins use the target's list rule with the constraint pushed into the query so `totalDocs` is honest; `PopulationService` takes an optional viewer, so trusted server-side callers are unchanged. Not covered: `afterRead` hooks of the related collection do not run on populated documents, as before.)* Original finding:
- **Verified: populated relationships ignore the target collection's `access.read`.** A probe test showed a `read: false` collection returning 403 when fetched directly but returning its full document when populated through a readable collection (`ref: { id, note: "TOP-SECRET" }`). `PopulationService` has no access logic at all. This is the same class of leak as the hash, and probably the larger one. It is not fixed here because enforcing it changes what existing sites return: populated media, authors and categories could start coming back as bare IDs for visitors. Needs a decision on the contract (strip to the ID, or drop the field), a per-document read check with the request user, and an opt-out. Treat as the first item of the next phase.
- **Not done in Phase 3:** the admin label collision, typegen gaps, `minRows`/`maxRows`, rich-text sanitising, `restrictTransforms`, `useLivePreview` origin, `urlPattern` `{field}`, `ignoredFields`, and the anonymous `GET /api/schemas` trim. Those are listed under Phase 4 in §5.
- **`useLivePreview`.** Default `serverURL` to `window.location.origin`'s parent origin check; keep `'*'` only when explicitly passed.
- **`urlPattern`.** Resolver accepts `{field}` as documented, in addition to `{{field}}`, `:field` and Jexl.
- **Protected-field PATCH.** Add `ignoredFields: string[]` to the 200 response when write access drops fields.
- **Arrays.** Add `minRows` / `maxRows` to the array field type, validation, and admin UI.
- **Typegen.** Emit block `id` and `variant`, type `richText` as `string`, and include `join` fields.
- **Schema endpoint.** Anonymous `GET /api/schemas` returns only branding and auth-screen flags; the full schema needs a signed-in user.
- **Admin labels.** Key field label and description lookup by `blockSlug + fieldName`.

### 4.8 Docs

- Getting started: a short "Before you deploy" checklist (access rules, first admin, email transport, `DYRECTED_SETUP_TOKEN`).
- Fix `urlPattern` examples, document `afterTransition` as the publish hook, document the draft-preview-from-not-found pattern, `initialData` limits, `getLocalClient`, and rate-limit `skip` for in-process calls.
- Run `/api-doc-hitl` for every page in `apps/docs`, and follow `DOCS_PHILOSOPHY.md`.

## 5. Rollout

| Phase | Contents | Release |
|---|---|---|
| 1 (security) | 4.1 (reset token, action URLs, invite), 4.3 | Patch, ship first |
| 2 (safe defaults) | 4.1 (setup token, email result), 4.2, 4.4, 4.5 env template | Minor |
| 3 (correctness) — done | 4.7 (global PATCH, `where`, seed, unique, role shape, Cloudinary, dimensions, Postgres notices), plus the populated-relationship hash leak | Minor |
| 4 (access and filters) — done | Populate respects the target's `access.read` and field rules, strict `where` filters (`strictFilters`), SDK field errors so the admin shows `409` on the field | Minor |
| 5 (packaging and remaining correctness) | 4.5 clients + rate limit, 4.6, typegen, schema endpoint, rich text, arrays, admin label collision | Minor |
| 5 (docs) | 4.8 | With each phase |

Phase 1 changes the shape of two responses (`forgot-password` for anonymous callers, `invite` for under-privileged callers). Both are bug fixes, but note them in the changelog and notify the reporter.

Global `PATCH` merge (Phase 3) is the one deliberately breaking change. Ship behind `globals.patchMode: 'merge' | 'replace'`, default `'merge'`, with a one-release warning when `replace` semantics would have differed.

## 6. Testing

Every item gets a failing test first, in `packages/core/src/__tests__` unless noted:

- Anonymous `forgot-password` with `sendEmail:false` returns no `token` or `resetUrl`. Authenticated admin still gets them.
- `forgot-password` and `invite` with an off-origin `resetUrl` / `inviteUrl` → 400. Allow-listed origin → accepted.
- Editor invite with `roles: 'admin'` → 403 or role dropped per `access.create`. Admin invite → succeeds.
- `PATCH` on `__admins` response has no `password`, `salt`, or tokens.
- Production with no `email` → `emailSent: false` and an `emailError`.
- `where[slug][equals]=x` filters; garbage `where` → 400.
- `POST …/seed` mounted on collections and globals; SDK `initialData` seeds an empty collection.
- Global `PATCH {logo}` keeps other fields.
- Duplicate `unique` value → 409 with field name, on all four adapters (`adapter-contract-tests`).
- Rich-text save strips `<script>`, `onerror`, `javascript:`.
- `NODE_ENV=production` error response has no `stack` (regression for 13o).
- CLI snapshot test for the self-hosted `.env.example` and starter `__admins` access.
- Bundle check: `@dyrected/react/site` import graph contains no `@dyrected/admin`.

## 7. Open Questions

1. Should `forgot-password` return the token to authenticated *non-admin* callers who pass `update` access on the target? Proposal: admins only.
2. Is `ENCRYPTION_KEY` read by `dyrected-pro` or Cloud? Keep it in the cloud template if so.
3. Resolved: `afterChange` does not fire on publish (issue 11). Docs fix, plus decide whether to add an `afterPublish` convenience.
4. Should `init` refuse to start the dev server when `__admins` has no access rules?
