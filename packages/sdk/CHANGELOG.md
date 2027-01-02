# @dyrected/sdk

## 2.50.0

## 2.49.0

### Patch Changes

- 07a059c: - Relationship fields always offer **Create new**, including while the related collection is empty.
  - The first-account screen asks for the required text fields on your admins collection, such as `name`. The `init` status now returns them as `requiredFields`.
  - AI Proposals has status tabs, a **Refresh** button, and reloads when you return to the browser tab.
  - After a proposal is approved or rejected, other pages no longer show the old value while they reload.
  - A project with no collections yet picks up its first deploy when you return to the admin.

## 2.48.0

## 2.47.0

## 2.46.2

## 2.46.1

## 2.46.0

## 2.45.2

## 2.45.1

## 2.45.0

## 2.44.0

## 2.43.2

## 2.43.1

## 2.43.0

### Minor Changes

- ec3cb97: Editors can now move between the admin and their website, and ask for help.

  - **View site** in the admin sidebar, shown when `admin.siteUrl` is set.
  - **Edit this page** button for signed-in editors: `admin.editBar` with `<DyrectedEditBar>` and `<DyrectedEditTarget>` for Next.js, Nuxt, React and Vue.
  - Editor links accept `?view=preview` or `?view=form`.
  - **Ask my developer**: `admin.askDeveloper` opens WhatsApp or email with a message naming the content.
  - `dyrected doctor` checks these settings.

## 2.42.0

## 2.41.0

### Minor Changes

- e960bc8: Add first-class `defineColorField` (`type: "color"`), expand skill field/rendering guidance, and add `dyrected doctor` modeling checks:

  - Add `ColorField`, `ColorFieldAdmin`, and `defineColorField` in `@dyrected/core` (with hex validation and OpenAPI string schema) and re-export from `@dyrected/sdk`.
  - Add `ColorPicker` (color swatch trigger, native color wheel, preset swatches, hex input, and clear button) in `@dyrected/admin` and map `color` in `field-renderer`, `spreadsheet-layout`, and CLI `type-generator`.
  - Add [color.mdx](apps/docs/content/docs/model-content/fields/color.mdx) and expand `modeling.md` / `frontend.md` skill references to cover all exported `@dyrected/core` field definers and `DyrectedMedia`.
  - Add `dyrected doctor` advice checks `model.color-as-text`, `model.email-as-text`, `model.date-as-text`, and `model.url-as-text`.

## 2.40.1

## 2.40.0

## 2.39.0

## 2.38.0

### Minor Changes

- d32bd0e: - Dates read as "26 Dec 2026", the calendar has month and year menus and a Today button, and times are picked on a 12-hour clock.
  - **Form layout** opens beside the form, which reorders as you drag.
  - **Compare to live** scrolls both pages together and outlines what changed, on sites using this version of `useLivePreview`.
  - Password boxes on the sign-in screens have a show/hide button.
  - Class overrides with a screen-size or state prefix now take effect. Among other things, the Compare to live page view uses the full width again.
  - Larger sidebar rows, edit tabs and drag handles on touch, and named buttons for screen readers.
- 791af26: - New `auth.inviteFields` on an auth collection lists details the invited person fills in with their password. The admin's invitation screen shows them, `verifyToken` returns them as `inviteFields`, and accepting is refused while a required one is empty. `dyrected doctor` reports a name that can't be asked for.
  - Invitations sent from the admin's **Invite** button now go to `auth.urls.invite` when you set it.
- 9181dd5: `DyrectedLink` renders a `url` field, with the editor's label and the new tab and nofollow choices. `Blocks` now warns while you develop when a block type has no component.
- f477399: The setup page shows one path in four steps (install, model, check, hand over) and opens only the next one. Developers get a short command and task; the long prompt is for AI app builders. `setupSteps` is exported from `@dyrected/sdk` so other pages can show the same steps.

  The prompt for AI app builders is now a few lines that send the builder to the full guide on docs.dyrected.com. `@dyrected/knowledge` exports it as `SETUP_PROMPT_CLOUD` and `SETUP_PROMPT_SELF_HOSTED`.

### Patch Changes

- 4604eeb: - **Duplicate** asks for the title and any unique values before it creates the copy, suggesting `home-copy` or "Home (copy)". A new `admin.onDuplicate` field setting (`"ask"`, `"auto"`, `"clear"` or `"keep"`) changes that per field.
  - The edit screen's tool rail no longer sits off the right edge of the window when the live preview is open.
  - Trash reports a failed load with **Try again**, tells a search with no matches apart from an empty trash, names who deleted each entry, and uses cards on tablets as well as phones. The Trash API returns `deletedByName`.
  - The CSV import dialog stays open on an outside click, and can't be closed while rows are importing.
  - Buttons, checkboxes, list titles and media chips are easier to hit on touch screens.
- 9181dd5: Two error messages now say what to do. A browser request that cannot reach your server names both addresses and the CORS setting to check, and a Cloud compatibility warning from inside a dependency says whether you can ignore it.

## 2.37.0

### Minor Changes

- 5b5c5d2: Lists, headers, forms and media are easier to use.

  - **Actions** take a `condition`, so "Start baking" shows only on orders that are new. The server checks it too.
  - **Fields** take `admin.position: "sidebar"` to sit beside the form. Collections with drafts or a workflow show the publishing status there.
  - **Numbers** are shown with thousands separators. Use `format: "plain"` for years and reference numbers.
  - A table row opens its record, and the other actions are in a menu at the end of the row.
  - Page headers keep the main button last. Refresh, import, export and Trash are in the menu beside it.
  - On phones, totals scroll in one row and search and filters are behind one button.
  - Number steppers appear only when a field has both `min` and `max`.
  - Cards name values such as numbers and dates, media show readable names and flag missing alt text, and the CSV file picker works from the keyboard.
  - **Link fields** let editors tick "Open in a new tab" and "Don't let search engines follow it", saved as `newTab` and `noFollow`. Your site applies them.
  - Tabs stay pinned under the edit header. Inside a block, a **Back** button, the full path and previous and next arrows take their place.
  - On wide screens, Layout, Activity and Preview are in a rail on the right. Document info and Delete stay in the "More actions" menu, now a grid icon.
  - **Activity** replaces the history and workflow panels. It shows the status, the reviewer's note, a warning when edits aren't live, and one timeline of changes and status steps.
  - The publish button offers **With a note** on workflow steps, and shows for people who can approve but not edit. The status now updates after a step.
  - Autosave works again while the live preview is open.
  - On phones, the edit screen has one header, with the menu button in it, and a one-line path inside a block.
  - On phones, the publishing button is in a bar at the bottom of the edit screen, so the title stays visible.
  - On tablets, the media library shows folders as it does on phones.
  - Times are shown on a 12-hour clock.
  - **Workflows** can lock a state (`locked`) and require a different person for a step (`requireAnotherUser`). `definePublishingWorkflow` takes `lockDuringReview` and `requireAnotherApprover`. All are off by default.
  - Workflow history and the audit log include the person's name, or their email, as `actorName` and `userName`. In workflow history, only people who can see drafts get names.
  - **Security:** `__published` and `__workflow` sent by a client are now ignored. Before this, an ordinary save could publish content nobody had approved.
  - Replacing a file in a collection with a workflow now makes a draft. The published file stays live until the new one is published.
  - A save that arrives as an entry is submitted can no longer change locked content.
  - A note left on the last step shows above the form, with a dot on Activity.
  - **Compare to live** works again, names the field that changed inside a section, marks removed and added words in place, shows photos, and has the publish button. It appears only when there is something to compare. With a preview set up, a Page tab shows the published page beside the draft. It reads from the new `GET /api/collections/:slug/:id/published` route, or `client.publishedVersion()`.
  - The live preview only exchanges messages with its own frame.

## 2.36.1

## 2.36.0

## 2.35.3

## 2.35.2

## 2.35.1

### Patch Changes

- 4789935: Live preview now shows global placeholders filled in. The Admin asks the server to resolve the unsaved draft (`POST /api/preview-interpolate`) before sending it to the preview, so it works with `useLivePreview` in React and Vue and with `previewMode: "token"`, without changes to your site.

## 2.35.0

### Patch Changes

- fc737b4: Global variable placeholders can now be resolved when content is read. Write `{{ globals.pricing.pro }}` (or `{{ pricing.pro }}`) in a `text`, `textarea`, `richText` or `json` field, then ask for it with `?interpolate=true`, `interpolate: true` on the SDK and server client, or `interpolateTemplate()` in your own code. `currency`, `lowercase` and `default` filters are supported. Stored content is unchanged, and a reader only sees values from globals they may read.

## 2.34.2

## 2.34.1

## 2.34.0

## 2.33.1

## 2.33.0

## 2.32.0

## 2.31.0

## 2.30.0

## 2.29.0

## 2.28.0

## 2.27.1

## 2.27.0

### Minor Changes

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

- eb7ccbd: Name the project and the tenant with separate headers, following the site-to-project rename.

  - `X-Project-Id` names the project (the isolated data set a request is for). `X-Site-Id` is the same header under its old name and is still accepted, so nothing breaks. When both are sent, `X-Project-Id` wins.
  - `X-Tenant-Id` names the tenant a cross-tenant role is acting as inside a project (`admin.multiTenant`). The server never reads the tenant from the project headers, so a project id can no longer be stamped on a record as a tenant.
  - SDK: new `projectId` and `tenantId` client options. `siteId` still works as an alias for `projectId`. The client sends both project header names so a newer client still reaches an older server.
  - Admin: the switcher picks the tenant (sent as `X-Tenant-Id`) when `admin.multiTenant` is set, and only for cross-tenant roles. Without it, the switcher picks the project as before. The tenant filter, bulk warning and errors now say "tenant" instead of "workspace".

- 2f54d43: Accept `projectId` wherever `siteId` named a project, following the site-to-project rename. Nothing is removed: `siteId` keeps working as an alias, and when both are set `projectId` wins.

  - Core: `projectId` on `CollectionConfig` and `GlobalConfig` restricts the item to one project. `/api/schemas` now sends both `projectId` and `siteId` for each collection and global.
  - SDK: the serialized collection and global types include `projectId`.
  - Admin: `<AdminUI>` and `<AdminStandalone>` take a `projectId` prop (`siteId` still works), the standalone app reads `VITE_PROJECT_ID`, and the sidebar badge on project-specific collections says "project".
  - CLI: `sync:schema` and `nav push` accept `--project-id` and `DYRECTED_PROJECT_ID`. `--site-id` and `DYRECTED_SITE_ID` still work, and the messages say "project".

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

### Patch Changes

- f521443: Close four holes in the auth endpoints. Upgrade promptly if your site has signed-in editors or lets anyone reach `/api`.

  **Security fixes**

  - **Reset tokens are no longer handed to anonymous callers.** `POST /forgot-password` with `sendEmail: false` used to return a working reset token and link to anyone who knew an account's email. It now returns `403 ADMIN_REQUIRED` unless the caller is a signed-in administrator. Normal requests (no `sendEmail: false`) are unchanged: the email is sent and no token is returned. `createPasswordResetToken()` in the SDK therefore needs an administrator's session.
  - **Invite and reset links can only point at an allowed origin.** `resetUrl` and `inviteUrl` from a request body used to be accepted as-is, so a caller could trigger a genuine email whose link went to their own site. A link must now use the server's own origin, `admin.adminUrl` / `DYRECTED_ADMIN_URL`, `admin.siteUrl`, an origin in `cors.origins`, or one listed in the new `auth.allowedActionOrigins`. Anything else returns `400 INVALID_ACTION_URL`. Links set in `auth.urls` are unchanged.
  - **Invites follow the collection's access rules.** `POST /invite` used to write the request's `data` straight onto the new account, so any signed-in user could invite an account with `roles: 'admin'`. It now runs the collection's `create` rule (or `update` when re-inviting a pending user) and each field's write access, drops fields the caller may not write, and ignores `password`, `id` and lockout keys. Callers the rules refuse get `403`.
  - **Password hashes are no longer returned in create, update or transition responses** for auth collections. Reads and lists already stripped them.

  **Check before upgrading**

  - If your front end sends `resetUrl` or `inviteUrl` for an origin that is not your API origin, add that origin to `cors.origins`, `admin.siteUrl` or `auth.allowedActionOrigins`, or the request now fails with `400`.
  - If editors invite teammates, make sure your auth collection's `roles` field (or whichever field grants privilege) has `access.create` / `access.update` limited to administrators. With no rules the collection stays open, as before.

## 2.26.0

## 2.25.0

### Minor Changes

- d5ce626: White-label the admin and enforce role menus.

  **Behaviour changes to know about**

  - The admin no longer adds `- Dyrected` to the browser tab title. The suffix is now `meta.titleSuffix` if set, otherwise `- <app name>`, otherwise nothing. Projects that set `titleSuffix` or `branding.logoText` see no change.
  - Transactional emails, the API docs page, the OpenAPI title and the AI assistant no longer name "Dyrected" when no app name is configured. Set `admin.branding.appName` to name your product.
  - Cached navigation preferences are now kept per signed-in user and cleared on sign-out. Previously one user's layout could appear for the next user on the same browser, including items they should not see.
  - A `null` response from the preferences endpoint now resets to the default instead of keeping a stale local copy.

  **New**

  - `admin.branding.appName`, `logoDark`, `logoAlt`, `hidePoweredBy`; `admin.features.systemInfo` / `setupPrompt`; `admin.links.docs`; `admin.strings` for sign-in and storage copy. New helpers `resolveAppName`, `resolveTitleSuffix` and `resolveAdminString` in `@dyrected/core`.
  - Sign-in, first-user and single sign-on screens show the configured logo and app name, and the title and favicon apply before login.
  - Role menus: administrators can design and enforce the sidebar for a role (`admin:navigation-policy`, role scope), and preview any role with `GET /api/admin/navigation?asRole=<role>` (`client.getNavigation({ asRole, raw })`). Menus only narrow `access`, never grant it. Personal layouts cannot add items to an enforced menu.
  - "Role Default" now takes effect: the sidebar reads personal, then role, then global, and publishing a role or global default strips the publisher's pins and own items.
  - `silent` option for `@dyrected/nuxt` to skip the dev-server URL banner.
  - The version lookup only runs for administrators when `features.systemInfo` is on.

## 2.24.3

## 2.24.2

## 2.24.1

## 2.24.0

## 2.23.0

### Minor Changes

- 6d67088: Custom admin components are now easier to write, harder to get wrong, and no longer need provider boilerplate in Vue.

  **For app developers**

  - **Vue custom components just work.** `useDyrectedForm()`, `useField()`, `useAdminTheme()` and the new `useAdminNavigate()`, `useAdminNotify()` and `useAccess()` work inside any custom field or slot component with no `provideDyrectedForm` call. Prop updates patch the component in place, so local state and input focus are kept.
  - **New hooks and composables.** `useAdminNavigate()` (`navigate` plus `to.collection/document/view/page`), `useAdminNotify()` (`success/error/info`) and `useAccess().can(operation, collection, doc?)` ship in `@dyrected/react` and `@dyrected/vue`. They are marked experimental. `useAccess` is a UI hint only; the server stays authoritative.
  - **Typed component keys.** Run `npx dyrected generate:types` and `defineAdminComponents({ fields: { ... } })` checks your keys against what your schema references. Untyped apps are unaffected.
  - **Better failure modes.** A component that throws shows an inline error card with a Retry button, and the rest of the admin keeps working. This includes errors thrown inside a Vue component. An unregistered key shows a placeholder in development and a warning (a generic placeholder in production).
  - **Unused registrations are flagged.** In development the admin warns once for each registered component the schema never references. Pass `warnUnusedComponents={false}` (or `:warn-unused-components="false"` in Vue) to silence it.
  - **Lazy components.** `React.lazy` and `defineAsyncComponent` components show a skeleton while they load.
  - **Nuxt auto-registration.** Drop a file at `components/dyrected/<registry>/<key>.vue` (for example `components/dyrected/fields/check_ins.scanner.vue`) and it is registered under that key. The `components` prop still wins on a clash, and nothing changes if you don't use the folder.

  **For plugin and integration authors**

  - `AdminComponents` gains `forms`, `viewLayouts`, `pages` and `customComponents`, plus the identity prop types `AdminFormComponentProps`, `AdminViewLayoutProps` and `AdminPageProps`. The first three are declared but not rendered yet; they are reserved for the custom forms, view layouts and pages work.
  - `@dyrected/sdk` exports `RegisteredComponentKeys`, and `Register` accepts `componentKeys`.
  - `@dyrected/core` exports `collectReferencedComponentKeys(schema)`, the scan the CLI and the admin both use.
  - `@dyrected/admin/public` exports `AdminBridgeProvider`, `useAdminBridgeContext`, `AdminComponentErrorBoundary`, `AdminComponentFallback` and the new hooks.

  **Upgrade notes**

  - No breaking changes. Existing registries (`fields`, `dashboard`, `collectionList`, `collectionView`) keep their props.
  - Regenerate types to get `Register.componentKeys`. If you hand-maintain a large `components` map in `admin.vue`, you can move entries into `components/dyrected/<registry>/` one at a time.

## 2.22.0

## 2.21.0

## 2.20.1

## 2.20.0

### Minor Changes

- 282b113: feat(auth): polymorphic email transport, custom templates cascade, headless tokens, and admin template management

  - **Polymorphic email delivery:** support both direct HTML and external template IDs with dynamic variables (Postmark, Seamailer, SendGrid) without serializing payloads into fake HTML.
  - **Multi-tier template cascade:** DB overrides (`__email_templates`) -> Collection config (`collection.auth.email.templates`) -> Global config (`config.email.templates`) -> Core defaults.
  - **Collection action URLs:** configure `auth.urls.invite` and `auth.urls.resetPassword` per collection to keep end-users from being routed to `/admin`.
  - **Token lifecycle & safety:** hardened password safety checks for null/empty passwords returning 401 `PASSWORD_NOT_SET`, protected against double-acceptance, and added token superseding with `invitedAt`.
  - **Headless tokens & token verification:** support `sendEmail: false`, `createInviteToken`, `createPasswordResetToken`, and `GET /api/collections/:slug/tokens/verify` (SDK `client.collection(slug).verifyToken(token, type)`).
  - **Admin UI template editor:** live CodeMirror HTML editor, desktop/mobile iframe preview, variable chip insertion, external template ID mode, test email dispatch dialog, and revert-to-default capability.

## 2.19.0

### Minor Changes

- 4ec4767: Add built-in Trash & Retention system and audit/roles field helpers across core, admin, SDK, and framework integrations:

  - **Core Trash & Retention**: Move deleted documents to internal `__trash` collection with deterministic IDs, freeing unique keys and keeping read paths clean. Configurable retention periods with automatic `dyrected:trash-purge` task runner integration.
  - **Audit & Schema Field Helpers**: Add `defineCreatedAtField`, `defineUpdatedAtField`, `defineCreatedByField`, `defineUpdatedByField`, and `defineRolesField` (with customizable `adminRole` authorization).
  - **Admin UI**: Add collection-level and global `/trash` views, 8-second undo toast on delete, media library trash support, empty trash confirmation dialog, and conflict drawer for "Restore with changes".
  - **Ecosystem**: Add `client.trash()` in `@dyrected/sdk`, `useTrash` in `@dyrected/react` and `@dyrected/vue`, `dyrected doctor` trash & retention diagnostics in `@dyrected/cli`, and secret-protected cron endpoints in `@dyrected/next`.

## 2.18.1

## 2.18.0

### Minor Changes

- cc65f29: `client.collection(slug).transition(id, name, opts)` now accepts an optional `input` object. It is sent with the transition request and passed to the transition's server-side `onTransition` handler, for example an amount the handler needs to act on.

## 2.17.0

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

## 2.16.0

## 2.15.0

### Minor Changes

- ff5c357: Detail View drawers, workflow actions, and list config improvements:

  - Join field rows (on the edit page) and detail-repeat rows (on the read-only Detail View) now open into a side drawer showing that row's own collection's Detail View config when it has one (falling back to the edit form otherwise), with a view/edit toggle and prev/next navigation between the already-loaded rows.
  - Auto-generated Detail View schemas now render join fields as a table instead of badge pills, and table-layout repeat fields no longer duplicate field labels already shown in the column header.
  - New `collection.actions` (`defineAction`/`displayAction`) let a collection define workflow actions that run against a single document independent of any view, rendered in the Detail View's header toolbar and/or inline via `displayAction(name)` — backed by a new view-less `POST /api/collections/:slug/actions/:action` route and a `client.collection(slug).runCollectionAction()` SDK method.
  - New `collection.admin.filter` / `sort` / `metrics` / `groupBy` apply directly to a collection's default list view, without needing to define a separate `views` array and mark it as the default.
  - Inline-editable Detail View fields now show their edit affordance by default on mobile instead of only on hover.

### Patch Changes

- 85a2ec4: - Respect `error.statusCode` from throwing `defineAction` handlers in the collection action runner instead of always returning HTTP 500, matching the workflow-transition error path. Single-row failures now return the thrown status (e.g. 400 for validation failures) with an `{ error: true, message }` body, and bulk runs report the per-row status.
  - Surface the server's error message in `DyrectedError` for string and bare `{ error }` response bodies, so admin action toasts show the actual validation message instead of a bare status code.

## 2.14.0

## 2.13.6

## 2.13.5

## 2.13.4

## 2.13.3

## 2.13.1

## 2.13.0

### Minor Changes

- e950c6e: - **Core Client/Server Clean Decoupling & Schema Serialization**:

  - Decoupled server-only AI services (`ai.service`, `ai-tools`, `rag.service`, `embedding.service`, `ai-rate-limit`, `observability`) strictly into `@dyrected/core/server`.
  - Cleaned the `@dyrected/core` root entry point to be 100% browser-safe, eliminating `pino` logger and Node.js built-ins (`os`, `fs`, `stream`) from client bundles and Next.js Turbopack applications.
  - Hardened `/api/schemas` serialization to forward `shared`, `siteId`, and collection-level `ai` configuration, plus field constraints (`unique`, `min`, `max`, `step`, `minLength`, `maxLength`, `pattern`, `allowedTypes`, `maxSize`, `virtual`, `promoted`, `ai`).
  - Added public AI readiness flags on the schema payload (`ai: { enabled: boolean, provider?: string, model?: string }`).

  - **First-Class Typed SDK AI Module (`@dyrected/sdk`)**:

    - Implemented typed `client.ai` namespace on `DyrectedClient`:
      - `client.ai.createThread(input?)`: Create a persistent conversation thread.
      - `client.ai.listThreads()`: Retrieve all conversation threads.
      - `client.ai.getThread(id)`: Retrieve a single thread by ID.
      - `client.ai.deleteThread(id)`: Delete a thread and cascade its messages.
      - `client.ai.postMessage(threadId, input)`: Post a prompt and receive assistant response.
      - `client.ai.listMessages(threadId)`: Fetch full history for a thread.
      - `client.ai.getAction(actionId)`: Fetch details of a pending human-in-the-loop action proposal.
      - `client.ai.executeAction(actionId)`: Approve and execute a sensitive action proposal.
      - `client.ai.rejectAction(actionId, input?)`: Reject a pending action proposal with feedback.
      - `client.ai.searchRAG(input)`: Semantic vector search across indexed collections.
      - `client.ai.reindexRAG(input?)`: Trigger manual document vector indexing.
      - `client.ai.chat(messages, options?)`: Stream raw chat responses from `/api/ai/chat`.
    - Replaced ad-hoc `qs` stringification with pure JSON payload transmission for delete-many and folder actions.

  - **Admin Sidebar Restructuring, Workspace Switcher & Dashboard AI (`@dyrected/admin`)**:

    - Moved the sidebar collapse toggle to the top-right of the logo row (`[Logo] Dyrected ... [collapse button]`).
    - Added a compact `WorkspaceSwitcher` (`h-8`, ~32px) directly underneath the logo row, with support for user-restricted site lists and dynamic switching.
    - Added `setSiteId` to `DyrectedContext` and `DyrectedProvider` with immediate TanStack Query cache invalidation and localStorage persistence.
    - Added an interactive **AI Assistant Spotlight Card** and **Ask AI Assistant** quick action button on the Dashboard.
    - Added an **AI Assistant** navigation item (`Sparkles` icon with `⌘J` shortcut badge) in the sidebar.
    - Positioned **Setup** on the bottom-left and the **ThemeSelector** on the bottom-right of the sidebar footer.

  - **CLI Recursive Layout Flattening (`@dyrected/cli`)**:

    - Updated `packages/cli/src/utils/type-generator.ts` to recursively flatten `row` layout containers into generated TypeScript interfaces so child fields are never omitted.

  - **Documentation Updates (`apps/docs`)**:
    - Documented OpenRouter and custom OpenAI-compatible provider configuration in `ai.mdx`.
    - Added multi-tenant architecture docs: overview, header-scoped tenanting, row-level tenanting, and dynamic schemas.
    - Added AI privacy and field-level PII scrubber documentation in `ai-privacy.mdx`.

## 2.12.0

### Patch Changes

- e601008: - **Digital Asset Management (DAM)**: Added folder hierarchy tree with desktop sticky sidebar and mobile pill carousel, Move to Folder modal, in-place asset replacement, MIME type filter chips, and full-width `MediaLibraryDialog`.
  - **Focal Point & Smart Cropping**: Integrated focal point picker in Media Inspector with automatic CSS `object-position` calculations in `<DyrectedMedia>` and dynamic CDN crop parameters in Cloudinary/API transformations.
  - **Spreadsheet Grid Cell Editors**: Added full in-cell editing for select, multi-select, link, date/datetime, media/image, and relationship pickers.
  - **Action Dialog & Form Engine Parity**: Added async hook support, `setValue(fieldName, value)` sibling mutation support, functional `defaultValue: ({ doc, docs, user }) => ...` serialization/client-evaluation, and unified document context across action dialog modals and collection forms.
  - **Sticky Table Headers & Mobile Scroll Container**: Consolidated table view scrolling into a single unified scroll container with pinned sticky header rows and sticky selection checkbox columns for smooth vertical and horizontal navigation on desktop and mobile.

## 2.11.0

### Patch Changes

- 0ecdf5c: - Fix Admin UI session staleness and authentication desynchronization:
  - Add proactive background token refresh timer scheduled 5 minutes before JWT expiration.
  - Refresh token on browser tab `focus` and `visibilitychange` when returning to an open dashboard.
  - Dispatch `dyrected:auth-unauthorized` and support `onAuthError` callback in `@dyrected/sdk` on 401 responses.
  - Automatically attempt token refresh on 401s in Admin UI, falling back to instant login gate transition if session is expired or revoked.
  - Fix user state leak bug in `DyrectedProvider` that prevented logout and login page rendering.
  - Call backend `POST /api/collections/:slug/logout` to revoke server session in `__auth_sessions` during logout.
  - Allow operational view component slots (`afterViewHeader`, `beforeViewHeader`, `beforeViewContent`, `afterViewContent`) to resolve components registered under either `components.collectionView` or `components.collectionList`.
  - Enhance action and confirmation dialogs for mobile and tall content:
    - Render as a mobile bottom-sheet (`max-sm:bottom-0`, slide from bottom, top grab handle) on small viewports.
    - Constrain all fields and custom modal components within the device viewport width (`w-full min-w-0 overflow-x-hidden`).
    - Enable independent vertical scrolling (`overflow-y-auto`) with fixed, docked headers and action footer buttons.
  - Add operational view Refresh button in [ViewHeader](file:///Users/busola/Work/dyrected/packages/admin/src/pages/collections/views/view-header.tsx) and mobile action menu:
    - Refetches both collection/view data and summary metrics in the background.
    - Keeps current datasets and stats on screen while displaying spinning and pulsing refetch indicators.
  - Update back button navigation on document edit and global editor pages to use browser history when available, preserving active operational view filters, sorting, and pagination.

## 2.10.1

### Patch Changes

- 2720377: - Added type-safe `when` declarative condition and expression builder to `@dyrected/sdk` and `@dyrected/core`.
  - Added framework parity for `useDyPath()` and `useDyPathHelper()` in `@dyrected/vue` and auto-imported in `@dyrected/nuxt`.
  - Enhanced CLI `upgrade` command to automatically refresh `.dyrected/ai-rules.md` with the latest canonical rules when upgrading packages.
  - Added Marketing Site Page Builder Architecture, Array Field Object Shape Contract, and Type Synchronization Workflow to `@dyrected/knowledge` prompt templates and AI rules.
  - Added `/docs/[...slug]` legacy catch-all redirect route in documentation.

## 2.10.0

## 2.9.0

### Minor Changes

- a484857: Operational Views: `defineView` / `defineAction` configuration helpers, view-aware admin sidebar and routing, table, kanban, calendar, cards (with multi-image carousels and edge-to-edge covers), and spreadsheet layouts, summary metric stat cards backed by the aggregation engine, an actions runner that resolves declarative mutations (`now()`, `input.*`, `doc.*`) or self-hosted handlers through the lifecycle-hook pipeline, and 4 new recipes in `@dyrected/knowledge`.

## 2.8.3

## 2.8.2

## 2.8.1

## 2.8.0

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

## 2.7.1

## 2.7.0

## 2.6.4

### Patch Changes

- be3da3f: Improve admin safety and auth onboarding across admin, core, and SDK.

  - add a professional invite dialog in admin with copyable invite URLs and role selection for new invites
  - support invite acceptance directly from admin invite links
  - pre-create pending invited users in auth collections so they appear in admin lists before acceptance
  - let invite and reset emails use clickable URLs with stronger email-client-safe HTML and visible link fallbacks
  - expand dashboard "Needs attention" checks with backend health and invite-related signals
  - replace browser delete alerts with admin dialogs, including typed confirmation before deleting auth users

- b84943e: Add Cloud-safe declarative hooks, broader declarative-expression validation, and clearer config diagnostics across core, admin, Nuxt, SDK, and CLI.

  - add declarative string hook support for collection/global `beforeRead`, `afterRead`, and `beforeChange`, field `beforeChange`, and field `admin.hooks.onChange`
  - preserve supported declarative hook strings during `sync:schema`, strip function hooks from Cloud payloads intentionally, and warn with exact schema paths
  - validate declarative access rules, string access policies, declarative hooks, `admin.condition`, and `admin.previewUrl` early with exact config paths and cleaner diagnostics
  - expose config diagnostics from `/api/schemas` so admin surfaces can consume them, and improve admin dashboard attention signals around config issues
  - improve Nuxt startup and reload reporting for invalid declarative config with formatted diagnostics instead of noisy raw errors
  - document the Cloud-safe access and hooks model more clearly, including synced string policies, `createdByCurrentUser` vs `isOwner`, declarative hook contexts, and short notes about early validation for access, hooks, preview, and `admin.condition`

## 2.6.3

## 2.6.2

## 2.6.1

## 2.6.0

### Minor Changes

- 42f007b: Add typed collection search config and backend-powered admin search across core, admin, and SDK.

  Improve admin document titles and list cell rendering for relationship, object, and array values, including nested relation title chains and nested field `admin.useAsTitle`.

  Add join-field admin actions to show or hide `Create new` and `View all`, with `View all` opening the related collection list pre-filtered by the join relationship.

## 2.5.65

## 2.5.64

## 2.5.63

## 2.5.62

### Patch Changes

- 4e5cfad: Type the SDK client and framework hooks against your generated schema automatically

  Previously the framework hooks were loosely typed: React's client came through context as `DyrectedClient<BaseSchema>`, and the Vue composables took an untyped `collection: string` with a hand-annotated `<T = any>` result. You got no slug autocomplete and no document types unless you passed a generic at every call site.

  Now `dyrected generate:types` emits a module augmentation that registers your schema globally:

  ```ts
  // dyrected-types.ts (generated)
  declare module "@dyrected/sdk" {
    interface Register {
      schema: DyrectedSchema;
    }
  }
  ```

  Once that generated file is part of your compilation, the SDK client and every framework hook (React, Vue, and Nuxt via auto-import) are typed against your schema with **no per-call generics**:

  ```ts
  // Vue
  const { docs } = useDyrectedCollection("posts"); // "posts" autocompleted, docs: Post[]

  // React
  const { client } = useDyrected();
  const { docs } = await client.collection("posts").find().exec(); // typed
  ```

  The mechanism is a new `Register` seam in `@dyrected/sdk`; `DyrectedClient` and `createClient` now default their schema type parameter to the registered schema, falling back to `BaseSchema` until the generated types are present. Existing code that passed an explicit schema generic is unchanged.

  Note for Vue: `useDyrected`, `useDyrectedCollection`, and `useDyrectedGlobal` now take a collection/global slug as their first type parameter. To override the inferred document type, pass both — `useDyrectedCollection<"posts", CustomPost>("posts")`.

  **Generated types now land in your app's source directory.** `generate:types` (and `sync:schema`) write `dyrected-types.ts` into `src/` (Vite/Next) or `app/` (Nuxt) instead of the project root. This is required for the schema augmentation to take effect: TypeScript only applies a `declare module` augmentation when the file is inside the program's `include` globs, and a `dyrected-types.ts` at a Nuxt project root is silently ignored. Your `dyrected.config.ts` stays at the project root. Pass `--output` to override the location.

  **Generator correctness fixes:**

  - Auth collections no longer emit a duplicate `roles` property. When your collection declares its own `roles` field (e.g. a `select`/`radio` with options), that definition wins — you get the enum union `"admin" | "editor" | "viewer"` instead of a conflicting second `roles?: string[]` declaration (which was a TypeScript error).
  - `multiSelect` fields now generate an array of the option literals — `("admin" | "editor")[]` — instead of a loose `string[]`, so multi-valued fields like `roles` stay typed as their allowed values.
  - The SDK's schema-generic constraint was loosened to a `SchemaShape` bound so a generated `DyrectedSchema` (built from named `interface`s, which lack an implicit index signature) satisfies it. Previously the augmentation silently fell back to `BaseSchema`.

  The Nuxt composables (`useDyrectedDoc`, `useDyrectedCollection`, `useDyrectedGlobal`) now return a properly typed `AsyncData<...>` instead of `any` — their `data` is typed as your document/global shape — and are constrained to your schema's slugs.

## 2.5.61

### Patch Changes

- b9b900b: Server-side (token) live preview now works end to end

  `previewMode: "token"` was previously a config value with backend endpoints but no admin integration. It's now wired up for server-rendered and statically generated frontends that can't receive `postMessage`.

  - `@dyrected/admin`: in `token` mode the live-preview pane mints a short-lived token from the current draft (debounced) and loads the frontend iframe at `previewUrl?dyPreview=<token>`, reloading on change. Click-to-edit and live-as-you-type remain `postMessage`-only.
  - `@dyrected/sdk`: new `createPreviewToken({ collectionSlug, documentId?, data })` to mint a token, plus `getPreviewToken(search)` and `PREVIEW_TOKEN_PARAM` helpers for reading the `dyPreview` token from a request's query string. `@dyrected/react` and `@dyrected/vue` re-export the helpers; `@dyrected/nuxt` auto-imports `getPreviewToken`.
  - `@dyrected/core`: the server now logs a startup warning when `DYRECTED_JWT_SECRET` is unset, since token-mode preview signs with it.

  Token mode is refresh-based (a mint + iframe reload per change) and embeds the draft in the signed token — see the Live Preview → Server-side docs for the security notes (set `DYRECTED_JWT_SECRET`) and the large-document URL-length caveat.

## 2.5.60

## 2.5.59

## 2.5.58

## 2.5.57

## 2.5.56

## 2.5.55

## 2.5.54

## 2.5.53

## 2.5.52

### Patch Changes

- ea1d99d: Upload MIME/size validation and add-media-from-URL.

  **Core (`@dyrected/core`)**

  - New `upload-validation` utility: `isMimeAllowed` (supports `*`, `type/*`, and exact `type/subtype` patterns, case-insensitive) and payload validation that returns a typed error with the correct HTTP status (`415 Unsupported Media Type` or `413 Payload Too Large`).
  - The media controller enforces a collection's `upload` config (`allowedMimeTypes`, `maxFileSize`) on upload and accepts external media references.

  **Admin (`@dyrected/admin`)**

  - Add media from a URL: `external-media` builder + `useAddMediaFromUrl` hook detect YouTube/Vimeo videos, direct image URLs, and generic files, and store them as reference-only media records (no file bytes). The media grid and preview components key off the resulting `mimeType` (`video/youtube`, `video/vimeo`, `image/external`, …) to render each asset correctly.
  - Media picker, media card, media library dialog, and media page updated to support external media and surface upload validation errors.

  **SDK (`@dyrected/sdk`)**

  - Support for external media references and upload validation feedback.

## 2.5.51

## 2.5.50

## 2.5.49

## 2.5.48

### Patch Changes

- 7cdfb01: Improve cloud admin auth collection resolution and delegated membership handling
  - Prefer the `__admins` collection for admin auth when present, then fall back to the configured `adminAuth.collectionSlug`, then the first auth collection
  - Return the resolved admin auth collection slug in public admin auth config so the admin UI and server agree on the active auth collection
  - Pass a normalized hook request context to delegated provider membership handlers so cloud-backed user management hooks can safely read query params and request headers
  - Preserve multipart upload behavior in the SDK by letting fetch set the multipart boundary automatically

## 2.5.47

## 2.5.46

## 2.5.45

## 2.5.44

## 2.5.43

## 2.5.42

## 2.5.41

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

## 2.5.40

### Patch Changes

- d5aa016: fix docs and global seeding

## 2.5.39

## 2.5.38

## 2.5.37

### Patch Changes

- 0b13e96: feat: add customizable field widths to collection edit layouts and unify list page view settings
  - Added customizable field widths (25%, 33%, 50%, 66%, 75%, 100%) to edit forms, enabling side-by-side field positioning.
  - Expanded the layout preferences API and SDK client to handle generic LayoutItem objects (`Array<{ name: string; width?: string }>`).
  - Consolidated the list view mode selector and column configure popovers into a unified "View Settings" panel.
  - Enabled column visibility toggles (checklists) directly inside the new unified view settings popover, syncing visible columns with the data table.

## 2.5.36

## 2.5.35

## 2.5.34

## 2.5.33

## 2.5.32

### Patch Changes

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

## 2.5.31

## 2.5.30

### Patch Changes

- 1a2e552: ### ✨ Features & Refactors

  - **Admin UI Customization**: Implemented the Admin UI component slot injection system along with Vue bridging support, allowing developers to inject custom components natively into the dashboard and lists.
  - **Onboarding & Setup**: Replaced prompt generation with an external guided setup flow, and added a new email template service.
  - **UI Refresh**: Updated admin CSS variables and layout container styling for improved aesthetics.

  ### 📚 Documentation
  - **Structural Changes**: Migrated feature documentation into dedicated guides.
  - **Cloud Rebrand**: Updated app dashboard documentation and references to point to the new `cloud.dyrected.com` domain.
  - **General Polish**: Expanded and updated documentation across multiple files (including fixing the YAML parser bugs in the new markdown format).

## 2.5.29

## 2.5.28

### Patch Changes

- fd36dfd: **Add universal sort parsing, admin CSS isolation, initial token support, and updated branding theme**
  - Added universal sort parsing in `@dyrected/core`:
    - New `parseSort` utility
    - New regression test for `sort=-updatedAt`
    - Exported parser from core
  - Integrated normalized sort handling across all DB adapters:
    - MongoDB
    - SQLite
    - Postgres
    - MySQL
  - Added admin/Dyrected Cloud initial token support:
    - Internal `initialToken` auth bypass path for Cloud-hosted dashboard bootstrapping
  - Added `defaultTechStack` support:
    - Setup prompt/provider context now supports default tech stack configuration
  - Added admin CSS isolation work:
    - Custom PostCSS plugin for scoping Tailwind styles
    - Prefixed/scoped admin animations
    - Disabled global Tailwind preflight
    - Scoped resets under `.dy-admin-ui`
    - Scoped prose and CSS variables away from `:root`
  - Updated branding/theme system:
    - Theme-aware logo support
    - Light/dark logo variants
    - Signal Lime / Violet semantic tokens
    - Typography and semantic CSS variable cleanup
  - Updated docs UI:
    - Docs layout/component structure refactors
    - Global docs styling update
    - Lighter lime background styling

## 2.5.27

## 2.5.26

### Patch Changes

- 7db84cc: **UI/UX Improvement for Admin**
  1. Boolean field layout support
     Added a new `CheckboxField` and made boolean fields default to checkbox, with `admin.layout: "switch"` available when a switch UI is preferred.
  2. Array/object field renderer refactor
     Moved array and object rendering out of `form-field-renderer.tsx` into dedicated field renderer files. Array fields now use draggable expandable cards with duplicate/move/delete actions.
  3. Safer React state/effect patterns
     Improved preferences/list-column state updates to avoid unnecessary renders and reduce maximum update depth risk. Also updated `AGENTS.md` with React effect/state safety guidance.
  4. Persistent user preferences
     Added server-backed preferences through the core router and SDK, while keeping local storage sync. Data table column visibility can now persist per user/server instead of only locally.
  5. Media picker/library consistency and table columns
     Refined media picker and media library layouts for consistency, adjusted media cards/grids/dialogs, and updated collection list table defaults/config behavior.
  6. Responsive table/tooling polish
     Modernized the data table layout, improved mobile responsiveness across table toolbar, filters, pagination, page header, and list page. Also added toolbar action support.
  7. Filter builder apply workflow
     Changed filters to use a draft/apply model so the popup does not close unexpectedly while editing. Also updated build/dependency config.
  8. Collection filtering system
     Added configurable filterable fields, a UI filter builder, URL/query integration, SDK/query-builder changes, and backend `where` sanitization for safer server-side filtering.
  9. Boolean filter fix, document context, and docs/specs
     Fixed boolean where-clause casting, passed `documentId` through the form engine, and added/expanded a large set of docs and specs around hooks, depth, filters, media, custom actions, and future work.
  10. Overhaul admin dashboard
      overhaul admin dashboard with recent activity feed, schema validation alerts, and enhanced UI components

## 2.5.25

## 2.5.24

## 2.5.23

## 2.5.22

## 2.5.21

## 2.5.20

## 2.5.19

## 2.5.18

### Patch Changes

- 09d6e92: Minor improvements
  - move Admin UI to @dyrected/react, add DyrectedMedia components, and introduce withDyrected Next.js config for dependency resolution.
  - consolidate React components in @dyrected/react, re-export from @dyrected/next, and add Next.js config wrapper
  - remove restrictive vertical scroll constraints across block builder, edit page, and media components
  - add password reset flow with token handling and UI views
  - add time picker field and image cropping functionality to media picker
  - enable image cropping, add clipboard file paste to media manager, and add support for date range pickers.

## 2.5.17

## 2.5.16

### Patch Changes

- 414b005: - feat: add generic typing to defineCollection and defineGlobal, introduce HookRequestContext, and enhance DynamicOptions interfaces.
  - feat: implement automatic document shape inference for collection and global definitions via field array analysis
  - feat: enhance rich text editor link management, add time support to date picker, and update radio field props
  - feat: add table support to rich text editor, introduce datetime field type, and improve form engine type safety.

## 2.5.15

## 2.5.14

### Patch Changes

- 959b5c5: Fix branding logo rendering by replacing the buggy comma operator with `getMediaUrl`. Resolve Nuxt module template and config-load path issues, and bundle the `qs` dependency inside the SDK to eliminate browser compatibility errors.

## 2.5.13

## 2.5.12

## 2.5.11

## 2.5.10

## 2.5.9

## 2.5.8

### Patch Changes

- refactor: type MediaPicker preview function with Media interface

## 2.5.7

### Patch Changes

- 890c56a: - **URL Field Evolution**: Implemented a modern dual-mode URL Field component featuring a direct toggle between external links and a dynamic internal page/document selector (complete with direct database slug binding and custom label fields).
  - **Global Settings Configuration**: Added native Global Configuration support, with robust schema validation, configuration normalization, hydration mechanisms, and full type safety across standard field components.
  - **Form Engine & Block Builder Revamp**:
    - Re-architected the Block Builder with interactive, collapsible block layout items, custom drag-and-drop sort handlers, and automatic field-value summary crawling for collapsed block previews.
    - Replaced the simple dropdown block selector with a visual center-aligned **Block Library Dialog Modal** featuring soft-indicator layer graphics.
    - Standardized external save triggers (header Save button & `⌘S` shortcut) using native HTML5 `form` attributes to bind seamlessly with the Hook Form submit engine.
    - Enlarged block titles and integrated center-aligned dashed "Add Block" buttons directly under the block lists for optimized edit flow.

## 2.5.6

### Patch Changes

- 2f2999e: # Dyrected CMS 10 Bugs Completed Resolution

  We have successfully diagnosed, documented, implemented, built, and verified the fixes for all **10 critical bugs** listed in our known bugs checklist. The entire monorepo builds flawlessly and the test suite passes 100%.

  Here is a summary of the accomplishments and resolution details.

  ***

  ## 🛠️ Summary of Resolved Bugs

  ### 1. **Bug 1 (MySQL EADDRNOTAVAIL Socket Error)**
  - **Fix:** Handled and caught connection failures in `packages/db-mysql/src/index.ts`. If `EADDRNOTAVAIL` is detected on macOS loopback environments, we print a highly informative log advising the user to replace `localhost` with `127.0.0.1` in their `.env` file.
  - **Reference File:** [packages/db-mysql/src/index.ts](file:///Users/busola/Work/dyrected/packages/db-mysql/src/index.ts#L105-L117)

  ### 2. **Bug 2 (MySQL Database Auto-Creation)**
  - **Fix:** Enhanced the adapter to check if the database exists prior to initializing the connection pool. It temporarily establishes a connection to the server without selecting a database, runs `CREATE DATABASE IF NOT EXISTS \`dbname\``, and gracefully closes the handshake.
  - **Reference File:** [packages/db-mysql/src/index.ts](file:///Users/busola/Work/dyrected/packages/db-mysql/src/index.ts#L79-L93)

  ### 3. **Bug 3 (PostgreSQL Parameter Mismatch)**
  - **Fix:** Refactored the `find()` queries inside the pg adapter to construct plain SQL query strings, passing them directly to `this.sql.unsafe(queryStr, params)`. This prevents nested tagged template literals from stripping parameterized `$N` value bindings.
  - **Reference File:** [packages/db-postgres/src/index.ts](file:///Users/busola/Work/dyrected/packages/db-postgres/src/index.ts#L65-L119)

  ### 4. **Bug 4 (Nuxt TS Configuration Import)**
  - **Fix:** Integrated dynamic loading of `"jiti"` (bundled natively with Nuxt/Nitro) inside `packages/nuxt/src/runtime/server/plugins/db.ts` to cleanly transpile and import `dyrected.config.ts` without raw ES Module "Unknown file extension" exceptions.
  - **Reference File:** [packages/nuxt/src/runtime/server/plugins/db.ts](file:///Users/busola/Work/dyrected/packages/nuxt/src/runtime/server/plugins/db.ts#L11-L40)

  ### 5. **Bug 5 (Nitro Runtime Import Resolution)**
  - **Fix:** Standardized module imports in the Nuxt context by replacing the problematic `"nitro/runtime"` import with `"nitropack/runtime"`.
  - **Reference File:** [packages/nuxt/src/runtime/server/plugins/db.ts](file:///Users/busola/Work/dyrected/packages/nuxt/src/runtime/server/plugins/db.ts#L2-L4)

  ### 6. **Bug 6 (Collapsible & Sortable Arrays)**
  - **Fix:** Redesigned array field lists into collapsible Cards utilizing draggable handle hooks, supporting both drag-and-drop reordering (`@dnd-kit/sortable`) and dynamic child attribute watch previews (displays key text values as a header preview).
  - **Reference File:** [packages/admin/src/components/forms/form-field-renderer.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/components/forms/form-field-renderer.tsx#L182-L330)

  ### 7. **Bug 7 (Path Duplication)**
  - **Fix:** Prevented redundant folder prefixes (e.g. `/dyrected/dyrected/`) from being appended to logo media URLs.
  - **Reference File:** [packages/admin/src/lib/utils.ts](file:///Users/busola/Work/dyrected/packages/admin/src/lib/utils.ts#L14-L24)

  ### 8. **Bug 8 (Media Previews)**
  - **Fix:** Added a direct URL/path string fallback rendering in the admin dashboard `MediaPicker` to instantly load images when an empty relationship payload is returned.
  - **Reference File:** [packages/admin/src/components/forms/fields/media-picker.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/components/forms/fields/media-picker.tsx#L45-L68)

  ### 9. **Bug 9 (Media Infinite Scroll)**
  - **Fix:** Upgraded the media library lists and selector modal dialog to use React Query's `useInfiniteQuery`, implementing an `IntersectionObserver` scroll listener to paginate assets.
  - **Reference Files:**
    - [packages/admin/src/pages/media/media-page.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/pages/media/media-page.tsx)
    - [packages/admin/src/components/media/media-library-dialog.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/components/media/media-library-dialog.tsx)

  ### 10. **Bug 10 (Slugs vs Labels / Dynamic Add Buttons)**
  - **Fix:** Swapped out hardcoded string actions with singularized schema collection labels (e.g. "Add Post", "Add Testimonial") and ensured singularized headers show everywhere.
  - **Reference Files:**
    - [packages/admin/src/components/forms/form-field-renderer.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/components/forms/form-field-renderer.tsx)
    - [packages/admin/src/pages/collections/list-page.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/pages/collections/list-page.tsx)
    - [packages/admin/src/pages/media/media-page.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/pages/media/media-page.tsx)
    - [packages/admin/src/components/media/media-library-dialog.tsx](file:///Users/busola/Work/dyrected/packages/admin/src/components/media/media-library-dialog.tsx)

  ***

  ## 🧪 Verification & Build Results

  ### Workspace Builds

  We executed a complete Turbo build for the entire monorepo containing 18 packages:

  ```bash
  pnpm build
  ```

  - **Result:** **`turbo build` passed with exit code 0!** All packages compiled perfectly, generating type definitions (`d.ts` / `d.cts`) and production-ready modules.

  ### Unit & Integration Test Suite

  We executed the Vitest package tests:

  ```bash
  pnpm test
  ```

  - **Result:** **32/32 tests passed successfully!**

## 2.5.5

### Patch Changes

- Normalize version to 2.5.5 to align all `@dyrected/*` packages in a fixed release group. All packages now move together on every future release.
- Updated dependencies
  - @dyrected/core@2.5.5

## 2.4.6

### Patch Changes

- Updated the CLI DX

## 2.4.5

### Patch Changes

- improve Nuxt server request URL handling

## 2.4.4

### Patch Changes

- fix react dependency issues

## 2.4.3

### Patch Changes

- change the way we import qs

## 2.4.2

### Patch Changes

- This release introduces a suite of new features and architectural improvements:
  - **Admin UI Enhancements**:
    - Clickable primary column in collection lists for faster navigation.
    - New **Tabs Layout** and **Row Layout** for better form organization.
    - Integrated **Icon Field** with a specialized picker.
    - Support for **Join Fields** to represent many-to-one relationships directly in forms.
    - **Inline Page Editing** mode via the Live Preview pane.
  - **Architecture**:
    - Extraction of Vue-specific logic into the new `@dyrected/vue` package.
    - Synchronized field types and configuration across the SDK and Admin.
  - **Integrations**:
    - Improved Nuxt and Next.js support with updated composables and components.
  - **Bug Fixes**:
    - Resolved build failures related to shadowing type declarations in `@dyrected/core`.
    - Fixed `@dyrected/vue` package exports for modern bundler compatibility.

## 2.4.1

### Patch Changes

- 5dd7403: fix: resolve SSR data fetching and dynamic route rendering in Nuxt and SDK

## 2.4.0

### Minor Changes

- Infrastructure standardization, MySQL adapter improvements, and SDK robustness testing.

## 2.3.0

### Minor Changes

- Standardize database infrastructure and implement field promotion.
  - **Field Promotion**: Added 'promoted' option to Collection fields to extract JSON data into native SQL columns for indexing and performance.
  - **Lazy Migrations**: Added 'renameTo' support for seamless field renames without breaking existing data.
  - **Auto-Seeding**: Standardized 'initialData' seeding logic across all adapters.
  - **MySQL Adapter**: New robust MySQL adapter implementation.
  - **Strict Filtering**: Improved query translation parity across all SQL-based adapters.

## 2.0.0

### Major Changes

- Updated all storage adapters to support `Uint8Array` buffers and file prefixing.
  - **Storage API Update**: The `buffer` parameter in `StorageAdapter.upload` and `resolve` now expects a `Uint8Array` instead of a Node.js `Buffer`. This ensures better compatibility across different JavaScript environments.
  - **File Prefixing**: Added support for an optional `prefix` parameter in `StorageAdapter.upload` to allow organizing files into subfolders or prefixes (supported by Cloudinary, S3, B2, and Local storage).
  - **Alignment**: Standardized `CloudinaryStorageAdapter`, `LocalStorageAdapter`, `S3StorageAdapter`, and `B2StorageAdapter` to strictly follow the `@dyrected/core` interface.

## 1.0.9

### Patch Changes

- d8e1f29: bump package versions and update export conditions for admin package

## 1.0.5

### Patch Changes

- Add functional exports for all database and storage adapters (e.g., mongodbAdapter, sqliteAdapter, s3Storage) to provide a more ergonomic API and fix runtime re-attachment errors in Nuxt.

## 1.0.4

### Patch Changes

- Standardize framework integrations for Next.js and Nuxt. Refactor AI setup prompt into a Senior Content Architect mission with explicit architecture and discovery requirements. Fix CLI Nuxt template for zero-import architecture.

## 1.0.3

### Patch Changes

- Standardized environment variable handling across Next.js and Nuxt integrations.
  - CLI now generates .env templates with framework-specific prefixes (NEXT*PUBLIC* / NUXT*PUBLIC*).
  - Next.js and Nuxt clients automatically resolve these prefixed variables for client-side use.
  - Added a dedicated `@dyrected/next/admin` component for easy dashboard embedding in Next.js.
  - Fixed TypeScript type generation for the Admin UI package.

## 1.0.1

### Patch Changes

- bfc3468: Initial public release of the Dyrected CMS ecosystem.

## 1.0.0

### Major Changes

- 00f9439: Initial major release of the Dyrected CMS ecosystem. This release establishes the core monorepo architecture, featuring a flexible CMS engine, a premium React-based Admin UI with warm light aesthetics, and native Next.js/Nuxt integrations. Key highlights include Jexl-based RBAC, a specialized media library with S3/Cloudinary support, live preview, automated audit trails, and a separated auth model for enhanced security.

  ### Breaking Changes

  **WHAT:**

  - Renamed `createApp` to `createDyrectedApp` across all core and framework packages.
  - Removed the hardcoded `/api` prefix from internal routing logic; API paths now default to the handler root or are controlled via `apiPrefix` config.
  - Administrative users are now isolated in a reserved `__admins` collection by default.
  - Standardized database adapter return types to ensure consistent ID handling across SQL and NoSQL providers.

  **WHY:**

  - The rename prevents naming collisions with native framework initializers (like Vue's `createApp`).
  - Decoupling the `/api` prefix provides better compatibility with Next.js/Nuxt server routes and custom proxy configurations.
  - The `__admins` separation ensures system-level security isolation from application-level user data.

  **HOW:**

  - Update your server entry points to use the new `createDyrectedApp` factory function.
  - If you have custom integrations targeting internal endpoints, ensure your base URL paths are updated to reflect the removal of the mandatory `/api` prefix.
  - If upgrading an existing installation, migrate your administrative users from the `users` collection to the new `__admins` collection.
