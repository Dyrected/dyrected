# @dyrected/admin

## 2.50.0

### Minor Changes

- f865b38: The Setup page for self-hosted apps now has two steps, waits for your content and updates when it arrives, and has an Invite editor button that opens the invite with the editor role chosen. It opens after you create the first admin account. A new project with only accounts and uploads no longer counts as having content.

### Patch Changes

- Updated dependencies [02bc583]
- Updated dependencies [f865b38]
  - @dyrected/knowledge@0.11.0
  - @dyrected/core@2.50.0
  - @dyrected/sdk@2.50.0

## 2.49.0

### Minor Changes

- f15be45: - `admin.allowNewOptions` on `select` and `multiSelect`: editors can add choices, and values already saved are offered again.
  - Reads with no signed-in user no longer include `createdBy`, `updatedBy` or `provider_metadata`. Declare the field with its own `access.read` to keep it public.
  - `defineImageField` keeps the literal `relationTo`, so it type-checks inside `defineCollection`.

### Patch Changes

- 07a059c: - Relationship fields always offer **Create new**, including while the related collection is empty.
  - The first-account screen asks for the required text fields on your admins collection, such as `name`. The `init` status now returns them as `requiredFields`.
  - AI Proposals has status tabs, a **Refresh** button, and reloads when you return to the browser tab.
  - After a proposal is approved or rejected, other pages no longer show the old value while they reload.
  - A project with no collections yet picks up its first deploy when you return to the admin.
- 75648ce: Dependency updates for `npm audit` warnings:

  - `nodemailer` 11, `mongodb` 7, and newer `mysql2` and `papaparse`.
  - `@dyrected/db-mongodb` now needs MongoDB server 4.4 or later, and Node.js 20.19 or later.
  - Removed `drizzle-orm`, which the SQLite and Postgres adapters listed but never used.
  - `@dyrected/plugin-notifications` accepts `nodemailer` up to 11.

- Updated dependencies [07a059c]
- Updated dependencies [2272607]
- Updated dependencies [75648ce]
- Updated dependencies [a0a8956]
- Updated dependencies [f15be45]
- Updated dependencies [8f8557f]
  - @dyrected/core@2.49.0
  - @dyrected/sdk@2.49.0
  - @dyrected/knowledge@0.10.6

## 2.48.0

### Minor Changes

- cb875ef: Custom components get a simpler contract.

  - `props.doc` is now the whole record everywhere, including for fields nested in objects, arrays and blocks, and carries the record's `id` once saved. Before, a nested field got the surrounding values merged together. If a component read a neighbouring value from `doc`, `row`, `record` or `data`, read it from `context.siblingData` instead.
  - New `useDocument()` returns `{ doc, id }` in custom fields, custom forms, action dialogs and detail views.
  - New `defineFieldComponent()` and `FieldComponentProps<TValue, TDoc>`, and `useField<TValue>()` is typed.
  - `row`, `record` and `data` are deprecated in favour of `doc`. They still work.

### Patch Changes

- 2900266: Fix `/aggregate` returning 404 for collections a host loads per request, which includes every collection on Dyrected Cloud. Metric cards on operational views now say why their figures could not be loaded, with a **Try again** button, instead of showing a dash without explanation.
- Updated dependencies [2900266]
  - @dyrected/core@2.48.0
  - @dyrected/sdk@2.48.0

## 2.47.0

### Minor Changes

- ec2ffc0: Connecting an AI tool now asks what it can see: **All content** or **Only what I pick**, with nothing chosen for you. **AI tools** has a new **Edit access** button that changes it later, without reconnecting.

  A change in behaviour for scripts that create tokens: `POST /api/mcp/tokens` now needs `access`, either `"all"` or `{ collections, globals }`, in place of the top-level `collections` and `globals`. Tokens you already have keep what they could see. A custom `mcpTokenStore` needs `updateAccess` to offer **Edit access**.

### Patch Changes

- Updated dependencies [ec2ffc0]
- Updated dependencies [294964c]
  - @dyrected/core@2.47.0
  - @dyrected/knowledge@0.10.5
  - @dyrected/sdk@2.47.0

## 2.46.2

### Patch Changes

- 51276dd: The AI tools page uses two columns on wide screens: connected tools and tokens on the left, connection details on the right. The token table shows a token's mode and creator under its name, and when it expires under when it was last used. With nothing connected yet, the page is a single column that walks you through connecting your first tool. Instructions are larger and more spaced out.
  - @dyrected/core@2.46.2
  - @dyrected/sdk@2.46.2

## 2.46.1

### Patch Changes

- c95f488: `admin.previewUrl` can now read `_workflow` on collections with `drafts` or a `workflow`, so published documents can open at their own address while drafts open in a preview route.

  - Internal links never resolve to the preview route. A link to an unpublished document gets the address it will have once published, and a link to a published document with a pending slug change keeps the published address.
  - Documents created before drafts were turned on now count as published (`_workflow.publishedRevision` is `1`).
  - An AI proposal for a never-published document no longer shows a live side.

- Updated dependencies [c95f488]
  - @dyrected/core@2.46.1
  - @dyrected/sdk@2.46.1

## 2.46.0

### Patch Changes

- db63aa0: Collection tables show the Status column again, and you can move an entry through its workflow from the row menu and from its View page.
- Updated dependencies [f6d7e63]
  - @dyrected/core@2.46.0
  - @dyrected/knowledge@0.10.4
  - @dyrected/sdk@2.46.0

## 2.45.2

### Patch Changes

- @dyrected/core@2.45.2
- @dyrected/sdk@2.45.2

## 2.45.1

### Patch Changes

- Updated dependencies [4fcd720]
  - @dyrected/core@2.45.1
  - @dyrected/sdk@2.45.1

## 2.45.0

### Minor Changes

- 86cb378: With sign-in available, the **AI tools** page shows steps for Claude, ChatGPT, Claude Code, Codex, Antigravity, app builders and Cursor, with a copy prompt for coding tools. Connected tools are listed below, and token setup moves under **Advanced**. Token snippets gain Codex and use the current Antigravity command.

### Patch Changes

- Updated dependencies [7b3c435]
  - @dyrected/knowledge@0.10.3
  - @dyrected/core@2.45.0
  - @dyrected/sdk@2.45.0

## 2.44.0

### Minor Changes

- 36f1383: On Dyrected Cloud, the **AI tools** page now leads with the sign-in address and names the project to tick, so no token is needed to connect. Tokens stay below for developer tools that can't sign in. A host turns this on with `mcp.signIn`; self-hosted apps look as before.

### Patch Changes

- Updated dependencies [36f1383]
  - @dyrected/core@2.44.0
  - @dyrected/knowledge@0.10.2
  - @dyrected/sdk@2.44.0

## 2.43.2

### Patch Changes

- 04d4157: Fix Save doing nothing on any form with a required `date` or `datetime` field. The form's validation crashed with `validator.min is not a function`, so no request was sent.
  - @dyrected/core@2.43.2
  - @dyrected/sdk@2.43.2

## 2.43.1

### Patch Changes

- 2fce532: The admin's Setup page gives AI app builders the prompt written for them, with no terminal commands, and a step for letting GitHub deploy.
- Updated dependencies [fa0edfe]
  - @dyrected/knowledge@0.10.1
  - @dyrected/core@2.43.1
  - @dyrected/sdk@2.43.1

## 2.43.0

### Minor Changes

- ec3cb97: Editors can now move between the admin and their website, and ask for help.

  - **View site** in the admin sidebar, shown when `admin.siteUrl` is set.
  - **Edit this page** button for signed-in editors: `admin.editBar` with `<DyrectedEditBar>` and `<DyrectedEditTarget>` for Next.js, Nuxt, React and Vue.
  - Editor links accept `?view=preview` or `?view=form`.
  - **Ask my developer**: `admin.askDeveloper` opens WhatsApp or email with a message naming the content.
  - `dyrected doctor` checks these settings.

### Patch Changes

- Updated dependencies [ec3cb97]
  - @dyrected/core@2.43.0
  - @dyrected/sdk@2.43.0

## 2.42.0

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
  - @dyrected/knowledge@0.10.0
  - @dyrected/sdk@2.42.0

## 2.41.0

### Minor Changes

- e960bc8: Add first-class `defineColorField` (`type: "color"`), expand skill field/rendering guidance, and add `dyrected doctor` modeling checks:

  - Add `ColorField`, `ColorFieldAdmin`, and `defineColorField` in `@dyrected/core` (with hex validation and OpenAPI string schema) and re-export from `@dyrected/sdk`.
  - Add `ColorPicker` (color swatch trigger, native color wheel, preset swatches, hex input, and clear button) in `@dyrected/admin` and map `color` in `field-renderer`, `spreadsheet-layout`, and CLI `type-generator`.
  - Add [color.mdx](apps/docs/content/docs/model-content/fields/color.mdx) and expand `modeling.md` / `frontend.md` skill references to cover all exported `@dyrected/core` field definers and `DyrectedMedia`.
  - Add `dyrected doctor` advice checks `model.color-as-text`, `model.email-as-text`, `model.date-as-text`, and `model.url-as-text`.

### Patch Changes

- Updated dependencies [e960bc8]
- Updated dependencies [e960bc8]
  - @dyrected/core@2.41.0
  - @dyrected/sdk@2.41.0
  - @dyrected/knowledge@0.9.3

## 2.40.1

### Patch Changes

- 40aa7a4: Improve global live preview editing UX in `GlobalEditorPage` and `LivePreviewPane`:

  - Stay on the edit screen after saving a global (matching collection edit pages) instead of redirecting to `/globals/:slug`, preventing full remounts and preserving the active tab, scroll position, and live preview iframe—especially on `detail: false` globals.
  - Open the live preview pane by default when a global defines `admin.previewUrl` (desktop split view; mobile starts on the `Edit` tab with the `Preview` switcher ready).
  - Lock the split-pane editor to the viewport height by negating the admin shell's outer padding so only the form column scrolls and no dead whitespace appears below either pane, and remove top padding when a sticky form tab bar is present.
  - De-emphasize the `Hide Preview` / `Preview` toggle as a secondary `outline` control with a subtle divider before the primary `Save` button, add an `Unsaved` status pill when dirty, hide the duplicate bottom form submit button, and constrain the phone-width preview box to the available frame size.
  - @dyrected/core@2.40.1
  - @dyrected/sdk@2.40.1

## 2.40.0

### Minor Changes

- 54dbec1: Add `admin.previewUrl` and scoped live preview / click-to-edit support for visual globals (headers, footers, navigation, banners, branding) with full backwards compatibility for existing sites:

  - Extend `GlobalConfig.admin` with `previewUrl` and `previewMode?: "postMessage"`.
  - Add optional `global` / `collection` scoping to `useLivePreview`, `useDyPath`, and `DyPathProvider` (React and Vue/Nuxt) so page previews and global previews coexist on the same route without overwriting state or cross-firing click-to-edit events.
  - Mount `LivePreviewPane` and click-to-edit field focus (`NestedEditorProvider`) in `GlobalEditorPage` when `global.admin.previewUrl` is configured.
  - Add CLI `doctor` checks warning when a global sets `previewMode: "token"` or advising against absolute `previewUrl` strings.
  - Update live-preview docs and skill references. Existing sites require no changes.

### Patch Changes

- Updated dependencies [54dbec1]
- Updated dependencies [2ebeb99]
  - @dyrected/core@2.40.0
  - @dyrected/knowledge@0.9.2
  - @dyrected/sdk@2.40.0

## 2.39.0

### Patch Changes

- a9dd831: Fixes filtering, board pagination, block validation, and two failing admin tests:

  - Add the `not_contains` query operator (case-insensitive, keeps null and missing rows) across `parseSqlWhere`, `parseMongoWhere`, `where-match.ts`, and the conformance memory adapter. The admin's **Does not contain** filter now maps to `not_contains`, and unknown operators warn and return no condition instead of falling back to `contains`.
  - Fix `in` and `not_in` on list fields (`multiSelect` and `hasMany` relationships) in SQLite, PostgreSQL, MySQL, and the conformance memory adapter to compare individual items instead of the whole JSON array, without substring matching.
  - Match `url` fields against their link value when stored as objects in SQL adapters and client-side table filtering.
  - Fix kanban **Load more** to fetch and append the next page instead of refetching page 1, keeping loaded pages intact across query invalidations.
  - Validate fields inside `blocks` (including `blockReferences`) on both the client and the server (`CollectionService.create`/`update` for non-workflow collections and `transitionWorkflow` when publishing), skipping fields hidden by `admin.condition` and allowing drafts/autosave to save with incomplete blocks. Show the block label and index in the admin error list. Existing documents with invalid blocks will now show validation errors when publishing or updating a blocks field.
  - Size the filter popover to fit the calendar when a date field is selected, refocus the filter value input after choosing a field, keep the table **No results.** message centered in view with a **Clear filters** button when filters or search are active, allow filtering `url` fields, and use the searchable user picker for `createdBy` and `updatedBy` (hidden when the current user cannot read the users collection).
  - Fix the `media-library-dialog` test mock and placeholder check so the full admin test suite terminates, and update the two failing `email-template-editor` tests.

- 9634d4b: Long arrays and blocks are easier to read: lists with more than three items open closed, with Collapse all and Expand all, an item count, and a thumbnail and warning mark on each row. Clicking an error or a field in the preview opens the item that holds it. Object fields now sit in a card you can see.
- 90ff252: The sidebar footer is one row: your account and the theme button. Customize Navigation and Setup are in the account menu. The edit screen's side column now lines up with the form, and the tool rail reaches the bottom of the window.
- 6619635: Table rows show up to three action links under the title again instead of only a `⋯` menu. With a mouse they show on row hover or keyboard focus. Move to trash and other destructive actions stay in the menu.

  Tables are now sorted by clicking a column heading. The separate Sort button is gone from the table view. Each editor's sort is saved to their account, and admins can set it for everyone from the Fields menu.

- Updated dependencies [a9dd831]
- Updated dependencies [167b33e]
  - @dyrected/core@2.39.0
  - @dyrected/sdk@2.39.0

## 2.38.0

### Minor Changes

- d32bd0e: - Dates read as "26 Dec 2026", the calendar has month and year menus and a Today button, and times are picked on a 12-hour clock.
  - **Form layout** opens beside the form, which reorders as you drag.
  - **Compare to live** scrolls both pages together and outlines what changed, on sites using this version of `useLivePreview`.
  - Password boxes on the sign-in screens have a show/hide button.
  - Class overrides with a screen-size or state prefix now take effect. Among other things, the Compare to live page view uses the full width again.
  - Larger sidebar rows, edit tabs and drag handles on touch, and named buttons for screen readers.
- 4604eeb: - **Duplicate** asks for the title and any unique values before it creates the copy, suggesting `home-copy` or "Home (copy)". A new `admin.onDuplicate` field setting (`"ask"`, `"auto"`, `"clear"` or `"keep"`) changes that per field.
  - The edit screen's tool rail no longer sits off the right edge of the window when the live preview is open.
  - Trash reports a failed load with **Try again**, tells a search with no matches apart from an empty trash, names who deleted each entry, and uses cards on tablets as well as phones. The Trash API returns `deletedByName`.
  - The CSV import dialog stays open on an outside click, and can't be closed while rows are importing.
  - Buttons, checkboxes, list titles and media chips are easier to hit on touch screens.
- 791af26: - New `auth.inviteFields` on an auth collection lists details the invited person fills in with their password. The admin's invitation screen shows them, `verifyToken` returns them as `inviteFields`, and accepting is refused while a required one is empty. `dyrected doctor` reports a name that can't be asked for.
  - Invitations sent from the admin's **Invite** button now go to `auth.urls.invite` when you set it.
- f477399: The setup page shows one path in four steps (install, model, check, hand over) and opens only the next one. Developers get a short command and task; the long prompt is for AI app builders. `setupSteps` is exported from `@dyrected/sdk` so other pages can show the same steps.

  The prompt for AI app builders is now a few lines that send the builder to the full guide on docs.dyrected.com. `@dyrected/knowledge` exports it as `SETUP_PROMPT_CLOUD` and `SETUP_PROMPT_SELF_HOSTED`.

### Patch Changes

- f477399: Plain element styles on your site, such as `a { color: blue }` or `button { padding: 30px }`, no longer restyle the embedded admin.
- 9515736: A `date` field now saves the day you pick at noon UTC, such as `2026-12-26T12:00:00.000Z`, instead of midnight in the editor's time zone. Your site shows the right day with ordinary date formatting, anywhere from UTC-12 to UTC+11. Before, a date picked east of London could read as the day before. Entries saved earlier keep their stored value until someone picks the date again. `datetime` fields are unchanged.
- Updated dependencies [d32bd0e]
- Updated dependencies [4604eeb]
- Updated dependencies [9181dd5]
- Updated dependencies [586ad4b]
- Updated dependencies [9515736]
- Updated dependencies [e59406a]
- Updated dependencies [791af26]
- Updated dependencies [9181dd5]
- Updated dependencies [f477399]
- Updated dependencies [704213f]
- Updated dependencies [4604eeb]
  - @dyrected/sdk@2.38.0
  - @dyrected/core@2.38.0
  - @dyrected/knowledge@0.9.0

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

- 64b9786: An empty image field can show the image your site falls back to, with `admin.placeholder: "{{ site_settings.defaultImage }}"`. The SEO plugin uses it, so an empty "Social image" shows your default.

### Patch Changes

- c0be85e: Make the admin work better on phones and touch screens.

  - The arrow beside **Publish** is visible again, and is hidden when there are no other actions.
  - Actions that only showed on hover now show on touch screens and on keyboard focus. Some of them never appeared with a mouse either; they do now.
  - Phones get a top bar with the page title and menu button, so the button no longer covers the page.
  - The CSV import dialog fits a phone screen. No dialog can be widened by its content.
  - In Trash, phones show a card per item with a full-width **Restore** button. Wider screens keep **Restore** pinned to the right of the table.
  - On the edit screen, **New** now names the collection and sits beside the title.
  - On screens narrower than 1024px, the edit screen's actions move into one labelled menu, with **Move to trash** last. **Publish** stays on screen.
  - Between 768px and 1023px, the edit form of a page with a live preview uses the full width again, not a third of it.
  - Form controls are more compact and share one height: 36px with a mouse, 44px on touch screens, where input text stays at 16px so phones and tablets do not zoom in. Labels and the space between fields are tighter.
  - Forms are easier to read: white fields with a soft border on a faintly tinted page, both taken from your theme's colours, a form no wider than about 720px, darker help text, and no placeholder that only repeats the label.
  - History shows field labels, option labels, the person's name and relative times.
  - The dashboard shows setup problems only to people who can fix them, and shows status labels, not stored values.

- 57bbd05: Security: every `/api/ai/*` route now needs a signed-in user, and a conversation thread can only be read, continued or deleted by the person who started it, in its own project. A user with no threads no longer sees other people's. A token that names no user, such as a live preview token, no longer counts as signed in. Deleting a thread removes all of its messages.

  The admin AI panel uses the current token for each request, and starts a new chat if the saved one is not yours.

  If a script calls `client.ai` with only an API key, sign it in first.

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
- Updated dependencies [b5cf248]
  - @dyrected/core@2.37.0
  - @dyrected/sdk@2.37.0
  - @dyrected/knowledge@0.8.0

## 2.36.1

### Patch Changes

- Updated dependencies [1f32bdc]
  - @dyrected/core@2.36.1
  - @dyrected/sdk@2.36.1

## 2.36.0

### Patch Changes

- Updated dependencies [b552cfb]
  - @dyrected/core@2.36.0
  - @dyrected/sdk@2.36.0

## 2.35.3

### Patch Changes

- @dyrected/core@2.35.3
- @dyrected/sdk@2.35.3

## 2.35.2

### Patch Changes

- 62321cb: Remove the raw project/site ID pill badge next to collection items in the sidebar.
  - @dyrected/core@2.35.2
  - @dyrected/sdk@2.35.2

## 2.35.1

### Patch Changes

- 4789935: Live preview now shows global placeholders filled in. The Admin asks the server to resolve the unsaved draft (`POST /api/preview-interpolate`) before sending it to the preview, so it works with `useLivePreview` in React and Vue and with `previewMode: "token"`, without changes to your site.
- Updated dependencies [4789935]
  - @dyrected/core@2.35.1
  - @dyrected/sdk@2.35.1

## 2.35.0

### Patch Changes

- Updated dependencies [17f58ba]
- Updated dependencies [250a5da]
- Updated dependencies [fc737b4]
  - @dyrected/core@2.35.0
  - @dyrected/knowledge@0.7.0
  - @dyrected/sdk@2.35.0

## 2.34.2

### Patch Changes

- 8d97403: Guard `normalizeOptions` with `Array.isArray(options)` so select/radio/multi-select fields do not throw `e.map is not a function` if a schema returns a non-array `options` value.
- Updated dependencies [7ac003c]
- Updated dependencies [8d97403]
  - @dyrected/core@2.34.2
  - @dyrected/sdk@2.34.2

## 2.34.1

### Patch Changes

- e0f5937: Show the sidebar logo, logo text, and collapse/expand controls even when `AdminUI` is rendered with `isEmbedded`.
- eafb92a: Hide the sidebar collection project/site pill when it matches the currently active `siteId` (prevents showing the project ID next to every collection in single-project and Cloud admins).
  - @dyrected/core@2.34.1
  - @dyrected/sdk@2.34.1

## 2.34.0

### Patch Changes

- Updated dependencies [f6b208f]
  - @dyrected/core@2.34.0
  - @dyrected/sdk@2.34.0

## 2.33.1

### Patch Changes

- 0cddbaa: Support plugin `overrides` on `admin.navigation` pages (for repositioning, relabeling, renaming, or gating plugin nav items), forward `options.access` to the `form-builder-center` admin page, widen custom admin pages to reduce unused horizontal margins (with `layout: "full"` padding support when chrome is visible), fix JEXL `&&`/`||` precedence in `form-builder_submissions` read access so signed-in staff can list submissions, and polish the Form Builder admin UI with field-type icons, quiet icon action buttons, WYSIWYG-lite field previews, a single-row studio toolbar with `Cmd/Ctrl+S` and toast notifications, a right-panel `Field | Form` tab switch, Google Forms-style inline dropdown choice editing with drag reorder and optional custom stored values, inline question editing on the selected card, and undo on field delete.
- Updated dependencies [0cddbaa]
- Updated dependencies [da5bcf0]
  - @dyrected/core@2.33.1
  - @dyrected/sdk@2.33.1

## 2.33.0

### Patch Changes

- Updated dependencies [65919b0]
  - @dyrected/core@2.33.0
  - @dyrected/sdk@2.33.0

## 2.32.0

### Minor Changes

- 62a4d93: `<DyrectedAdmin>` takes a new `componentSources` prop: a list of `{ url, integrity }` components bundles to load at run time, for hosts that serve several bundles, such as one per installed plugin. Each bundle is checked against its own integrity hash. They merge in order (a later source wins for any key two define), then `componentsUrl`, then `components`, so a project's own bundle overrides a plugin's. A bundle that fails to download or fails its check is skipped and logged, and the others still load. `componentsUrl` works as before.

### Patch Changes

- Updated dependencies [c9e7029]
  - @dyrected/core@2.32.0
  - @dyrected/sdk@2.32.0

## 2.31.0

### Patch Changes

- Updated dependencies [77cc837]
  - @dyrected/core@2.31.0
  - @dyrected/sdk@2.31.0

## 2.30.0

### Patch Changes

- Updated dependencies [7460006]
- Updated dependencies [ca73422]
- Updated dependencies [d9987cd]
  - @dyrected/core@2.30.0
  - @dyrected/sdk@2.30.0

## 2.29.0

### Minor Changes

- dd8d715: Custom components and plugins can build screens from the admin's own components. `@dyrected/react` now exports `Input`, `Textarea`, `Label`, `Button`, `Switch`, `Badge`, `Card`, `Tabs`, `Select` (with its parts), `RadioGroup`, and two that take a list of choices: `SelectInput` and `RadioOptions`. A page built from them matches the admin without copying its classes.

  `RichTextEditor` is exported too, with an `insertRef` prop that lets a button next to it add text at the cursor.

### Patch Changes

- Updated dependencies [ff8e7e9]
- Updated dependencies [fc599fa]
- Updated dependencies [cbc85c2]
- Updated dependencies [400e444]
- Updated dependencies [7dfa3fd]
- Updated dependencies [10cd860]
  - @dyrected/core@2.29.0
  - @dyrected/sdk@2.29.0

## 2.28.0

### Patch Changes

- Updated dependencies [42b601a]
- Updated dependencies [2c4b7b9]
  - @dyrected/core@2.28.0
  - @dyrected/sdk@2.28.0

## 2.27.1

### Patch Changes

- 66cf6c2: Add `webpackIgnore` and `turbopackIgnore` magic comments to the dynamic `import(objectUrl)` in `loadRemoteComponents` so Next.js 16 Turbopack and Webpack builds do not try to statically resolve the runtime Blob URL.
  - @dyrected/core@2.27.1
  - @dyrected/sdk@2.27.1

## 2.27.0

### Minor Changes

- 54ab9c8: Add `admin.multiTenant`, so the server owns who a record belongs to in a row-level multi-tenant app.

  - New `admin.multiTenant: { tenantField, userTenantField?, crossTenantRoles? }`. It applies to every collection that declares `tenantField`; shared collections are untouched.
  - On create, the server stamps the signed-in user's tenant, and rejects a different tenant with `403` instead of overwriting it. Cross-tenant roles create into the tenant selected in the admin (the `X-Tenant-Id` header) (`X-Site-Id`), or the tenant they name; with neither, the request fails with `400`. Anonymous requests are left to `access.create`.
  - On update, only cross-tenant roles can move a record to another tenant (`403` otherwise). Sending the unchanged value is allowed.
  - The same checks cover REST creates and updates, media uploads (before the file is stored), view-action updates and approved AI proposals.
  - Admin: the tenant field is hidden on create and read-only on edit for people confined to one tenant. Cross-tenant roles get a tenant filter in the table, cards, kanban and custom layouts (with an "All workspaces" option), and a warning in the bulk action bar when a selection includes records from other workspaces.
  - Admin: a **Sync schema** item in the tenant switcher, AI threads cached per tenant, and a project label on project-specific collections in the sidebar.
  - `applyTenantOnCreate`, `checkTenantOnUpdate`, `resolveTenantPolicy` and `isCrossTenantUser` are exported from `@dyrected/core`.
  - Fix: users limited to certain sites (`allowedSites`) were always refused with `403` when approving or rejecting AI actions, because the site check was called with its arguments in the wrong order.

  This guards writes only. Keep `access` rules on tenant collections to scope reads, updates and deletes.

- f1e9442: Make the brand colors apply across the admin, and keep links readable.

  - Hover and selected backgrounds, secondary buttons, muted panels, borders and helper text are now derived from the configured primary and accent colors, instead of staying on Dyrected's violet and lime tints. Installs that set no colors look exactly as before.
  - Links in rich text and other accent text use a new `--link` color: the accent, then the primary, whichever is readable as text on the background. If neither is, the first is darkened (or lightened in dark mode) just enough to reach WCAG AA contrast, keeping its hue. Previously rich text links used the primary, which is neon green on the default theme.
  - New optional `admin.branding.linkColor` to choose the link color explicitly. It follows the same readability rule.
  - `primaryColor` and `accentColor` now also accept `hsl(...)` values, which previously produced an invalid variable.
  - The shared-collection icon in the sidebar follows the accent color instead of a fixed purple.

- f1e9442: Let brands carry their second colour and shape the admin, and warn about colours that will not work.

  - `admin.branding.sidebar` (`"neutral"`, `"tinted"`, `"brand"`): the sidebar can use the accent colour as its background, with white or near-black text chosen automatically and the shade adjusted to stay readable. The active menu item keeps the primary colour, giving a neutral page, a branded sidebar and a primary for actions. When primary and accent are the same, the active item switches to the text colour.
  - `admin.branding.radius` (`"none"` to `"xl"`, or any CSS length) and `admin.branding.density` (`"compact"`, `"comfortable"`, `"spacious"`). Density scales the padding of table rows, sidebar items and cards.
  - Branding checks join the configuration diagnostics shown in **Needs attention**: unreadable colour values and primary colours that blend into the page, and unknown `radius`, `density` or `sidebar` values. They are warnings, not errors.
  - Neutral surfaces now follow the accent when only an accent is configured, so no violet or lime greys remain.
  - Selected cells in rich-text tables use the accent colour instead of a fixed periwinkle.
  - The colour helpers (`parseHsl`, `contrastRatio`, `pickLinkColor`, `sidebarTokens` and others) are exported from `@dyrected/core`.
  - Dashboard items no longer link to the Setup page when it is switched off.
  - The page, cards, pop-ups and text colours take a faint tint of the brand hue (saturation capped at 12% in light mode and 14% in dark), instead of Dyrected's lime-tinted page and charcoal. Link legibility is checked against these tinted backgrounds.
  - Every corner size (`xl`, `2xl`, `3xl` as well as `sm`, `md` and `lg`) now follows `branding.radius`, so `radius: "none"` squares inputs, tables and the calendar too. At the default radius the sizes are unchanged.
  - The brand colours also apply to the sign-in, first-user and single sign-on screens.
  - Text on the primary colour (button labels, the active menu item) is now chosen by measured contrast: white whenever it reaches 4.5:1, otherwise whichever of white and near-black reads better. Previously a rule of thumb about warm colours was used.

- 247802d: The admin can now load your custom components from a URL, so a host that cannot import them at build time (such as the Cloud-hosted admin) still shows your custom fields, forms, pages and slots.

  **For app developers**

  - **Build the components.** Put your registry (`defineAdminComponents({...})`) in `dyrected.components.ts` next to your config, or point to it with `admin.componentsEntry`. `npx dyrected bundle` (and `deploy`) then builds `components.js` alongside the server bundle, with a Subresource Integrity hash in `manifest.json`. React and Vue are both supported; see below.
  - **Load them.** `<AdminUI componentsUrl="https://…/components.js" componentsIntegrity="sha384-…" />`. The registry is merged with any `components` you pass directly, and yours win for a key both define. While the bundle loads the admin shows its splash; if it cannot load, the admin still opens with the defaults and a notice.
  - **Safe by construction.** The bundle is downloaded, checked against its integrity hash, and only then run, from the verified bytes (never a second download). Plain `http:` URLs are refused unless you set `allowInsecureComponents` for local development.

  **How React is shared.** The bundle does not ship its own React. `react`, `react-dom`, the JSX runtimes and `@dyrected/admin` (and its `@dyrected/admin/public` entry) are read from the admin that loads it, so hooks work. Packages such as `@dyrected/react` and `@dyrected/vue` are bundled as normal, and what they re-export from the admin resolves to the admin's own copy. Import everything as you always have.

  **Vue components work too.** Write your registry with `.vue` components as you do for Nuxt. `dyrected bundle` compiles the single-file components (`<script setup>`, plain `<script>`, TypeScript, scoped and global CSS), applies Vue's usual auto-imports (`ref`, `computed`, `onMounted`, ...), resolves the `~/`, `~~/` and `@/` path aliases, and wraps each component with the Vue-to-React bridge, so the Cloud-hosted admin renders it like any other. The bundle carries Vue's runtime-only build, and templates are compiled at build time, so nothing evaluates code at run time.

  - A new `@dyrected/vue/bridge` entry point contains only the bridge and `defineAdminComponents`, so a components bundle does not drag in the Nuxt-facing components. `@dyrected/vue` must be a version that has it.
  - Anything that only exists inside a Nuxt app (`#imports`, `#app`, `nuxt/app`, `useRuntimeConfig`, ...) cannot run in the hosted admin. The build reports each one as an error naming the import and what to use instead (props, the Dyrected composables, or the Dyrected client), rather than failing at run time.
  - Sass, Less and Pug in a component are rejected with a clear message; use plain CSS and HTML.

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

- a45de74: Read `*_PROJECT_ID` environment variables first with fallback to `*_SITE_ID`, emit `*_PROJECT_ID` and `projectId` in CLI scaffolds, and use the Cloud `/projects` schema sync endpoint with a 404 fallback to `/sites`.

  - `@dyrected/core`: admin-auth provider redirects include both `projectId` and legacy `siteId` query params.
  - `@dyrected/knowledge`: Cloud setup prompts ask for `Project ID` and `Project API key`.
  - `@dyrected/next`: `DyrectedAdmin` reads `NEXT_PUBLIC_DYRECTED_PROJECT_ID` before `NEXT_PUBLIC_DYRECTED_SITE_ID` and forwards `projectId`.
  - `@dyrected/nuxt`: `ModuleOptions` accepts `projectId` (`siteId` alias kept), runtime config reads `NUXT_PUBLIC_DYRECTED_PROJECT_ID` / `DYRECTED_PROJECT_ID` before `*_SITE_ID`, and exposes both `projectId` and `siteId`.
  - `@dyrected/vue`: `DyrectedAdmin` config and `useDyrectedAuth` accept `projectId` alongside `siteId`.
  - `@dyrected/admin`: standalone dev entry reads `VITE_DYRECTED_PROJECT_ID` before `VITE_PROJECT_ID` and `SITE_ID` fallbacks, and setup prompts use `Project ID` / `Project API key`.
  - `dyrected` CLI: `init` templates and instructions write `*_PROJECT_ID` and `projectId`; `sync:schema` and `nav push` post to `/cloud/workspaces/projects/:id/schema/sync` first and fall back to `/sites` on 404.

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

- 4812bbc: Polish the metric description sheet on touch screens.

  - The bottom sheet now has side padding, a grab handle, a left-aligned title with a properly aligned close button, and room for the iPhone home bar. Content scrolls inside the sheet instead of growing past the screen.
  - Breakdown notes are set apart under a "Breakdown" heading, with each row's label above its explanation, instead of running into the main text.
  - The info icon keeps its size but has a larger tap area, and the desktop tooltip and link popover use the same compact layout.

- bc22781: Fix four gaps in the kanban and calendar views.

  - Kanban: dragging a card into **Unassigned** now clears the record's group field. Before, the card moved on screen but nothing was saved. If the field is required, the save is rejected and the card returns to its column with a **Move failed** message.
  - Calendar: every record in the loaded date window now appears. The calendar used to stop at 100 records; it now requests further pages until the window is complete.
  - Calendar: the event panel's title uses the collection's `admin.useAsTitle` field, falling back to the calendar's title field, then `title` and `name`. Before, collections without a `title` or `name` field showed "Event Details".
  - Calendar: the view shortcuts shown in the view menu now work while the calendar has focus — `M`, `W`, `D`, `A`, `G` (Time Grid) and the N-day digit. They are ignored while typing in a field or when a modifier key is held.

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
  - @dyrected/sdk@2.27.0
  - @dyrected/knowledge@0.6.0

## 2.26.0

### Minor Changes

- 4f0c3e6: Explain metrics with `description`.

  - `ViewMetric` and `ViewSubMetric` accept an optional `description`. Cards that have one show an info icon: a tooltip on hover (or keyboard focus) for mouse and trackpad users, and a bottom sheet on touch screens. The choice follows the input device, not the window width.
  - Descriptions support `**bold**`, `*italic*`, `` `code` `` and `[links](https://…)`. Only `http`, `https` and `mailto` links are active, and everything is rendered as React elements, never HTML.
  - Sub-metric descriptions are listed under the card's description in the same tooltip or sheet.
  - `InfoHint` and `InlineMarkdown` are exported from `@dyrected/admin` and `@dyrected/admin/public` so custom React dashboard components can reuse the same behaviour.

### Patch Changes

- Updated dependencies [4f0c3e6]
  - @dyrected/core@2.26.0
  - @dyrected/sdk@2.26.0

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

### Patch Changes

- Updated dependencies [d5ce626]
  - @dyrected/core@2.25.0
  - @dyrected/sdk@2.25.0

## 2.24.3

### Patch Changes

- The "Protecting your own endpoints" section of the Custom Admin Pages guide now has a Nuxt server route next to the Next.js route handler. Both verify the session with `me()` and check the user's role, and both build the SDK client per request so one editor's token is never shared with another request.
- e10cada: The "Publish as Role Default" dropdown in the navigation editor now lists your project's own roles instead of four fixed names.

  **What was wrong**

  The dropdown only offered `admin`, `editor`, `operator` and `compliance`, so you could not publish a menu for a role like `external`, `finance` or `field_ops` from the admin.

  **What changed**

  - The roles come from the role field on your auth collection: the field named `roles` or `role`, or a select marked `admin.inviteRole`. Plain string options and `{ label, value }` options both work, and the first role is selected by default.
  - If the role field has no fixed options (for example a free-text or JSON field), the dropdown becomes a text box where you type the role name. **Publish** stays disabled until you enter one.
  - @dyrected/core@2.24.3
  - @dyrected/sdk@2.24.3

## 2.24.2

### Patch Changes

- 26cbfb7: The Custom Admin Pages guide now says clearly what a page's `access` rule does and does not protect.

  `access` decides who sees a page in the sidebar and who can open it by address. It is not a security boundary, because the page's code ships with the admin. If a page calls an endpoint in your own app, that endpoint has to check who is asking. The guide has a new "Protecting your own endpoints" section with a Next.js route handler that verifies the session with `me()` and checks the user's role.

- 584b404: The "Role Default" button in the navigation editor now shows for every user the server will accept, not only users whose role is exactly `admin`.

  **What was wrong**

  The server lets `admin`, `super_admin`, `superadmin`, `owner` and the collection's configured admin role publish a navigation layout for a role. The editor only checked for `admin`, so a `super_admin` could never see the button, even though saving would have worked.

  **What changed**

  The editor now uses the same `isUserAdmin` check as the server, so the button and the permission always agree.

  - @dyrected/core@2.24.2
  - @dyrected/sdk@2.24.2

## 2.24.1

### Patch Changes

- 0f6cd54: The admin no longer shows navigation entries a user can't open. Collections, globals, custom pages, workspaces, views and actions are now hidden when your access rules deny them, and opening one by URL shows a "no access" page instead of the screen.

  **What was wrong**

  Navigation was only filtered by role arrays like `access: ['admin']`. Rules written as functions, Jexl strings or named policies were ignored, so the sidebar listed collections and globals the user couldn't read. View and action access rules were sent to the admin but never used to hide anything, and a global's `access.read` never reached the navigation at all.

  **What changed**

  - `/api/admin/navigation` evaluates every kind of rule with the same resolver the API uses. A rule that throws hides the item. A rule that returns a row-level filter (`{ owner: { equals: user.sub } }`) keeps it visible, because the user can read some rows.
  - `/api/schemas` leaves out views the user can't read, and `/api/admin/navigation/badges` no longer counts items they can't see, including when they've customized their navigation.
  - Workspaces whose views are all hidden disappear, and so do groups left empty.
  - The admin sidebar and routes hide collections, globals and views you can't read, and hide actions you can't run. This uses `access.update`, the rule the server already checks when an action runs.

  This only affects what people see. Your access rules were already enforced by the API, so no data was exposed before and none is newly protected now.

  **Docs fix**

  The `AccessFunction` example used `user.roles contains 'editor'`, but Jexl has no `contains` operator, so that rule always denied. Use `'editor' in user.roles`.

- Updated dependencies [0f6cd54]
  - @dyrected/core@2.24.1
  - @dyrected/sdk@2.24.1

## 2.24.0

### Minor Changes

- c8df2c9: A collection or global can now replace its create and edit screens with your own component, while saving still goes through the normal pipeline: validation, access rules, hooks and drafts.

  **For app developers**

  - **Point a collection at a form.** Set `createForm`, `editForm`, or a `form` fallback for both in `admin.components`, then register a component under that key in `components.forms`:

    ```ts
    defineCollection({
      slug: "check_ins",
      admin: {
        components: {
          createForm: "check_ins.scanForm",
          editForm: "check_ins.reviewForm",
          formShell: "header", // "full" (default) | "header" | "none"
        },
      },
    });
    ```

    Globals take `editForm` and `form` the same way. A key that is not registered falls back to the built-in form, so an editor is never left with an empty screen.

  - **Choose how much of the page stays.** `formShell: "full"` keeps the header, status badge and Dyrected's Save bar, so you only re-lay-out the body. `"header"` keeps the header and leaves saving to your form. `"none"` gives your form the whole screen.
  - **Save with `useDocumentForm()`.** It returns the saved `document`, `permissions`, the `form` (values, errors, `setValue`) and `submit()`. `submit({ overrides, redirect, silent })` resolves to `{ ok: true, doc }` or `{ ok: false, errors }` and never throws. Server validation errors land on the matching field, so `useField(path).error` works with no extra code. `redirect` defaults to opening the new record after a create and staying put after an edit.
  - **Reuse the built-in inputs.** `<DyrectedField path="guestName" />`, `<DyrectedFields names={[...]} />` and `<DyrectedDefaultForm exclude={[...]} />` render the real inputs with their labels, conditions, widths, read-only state and `admin.component` overrides.
  - **Relationship drawers use it too.** Creating a related record inline opens the target collection's `createForm` with `presentation: "drawer"`. Set `formInDrawer: false` to keep the built-in form there.
  - **Vue and Nuxt.** `useDocumentForm()`, `DyrectedField`, `DyrectedFields` and `DyrectedDefaultForm` exist in `@dyrected/vue` with state as refs, and work inside a registered form with no manual `provide`.
  - **Safe by default.** A form that throws shows an error card with **Retry** and **Use default form**. `permissions` only decides what to show; the server enforces access on every save.

  **For plugin and integration authors**

  - `@dyrected/core` exports `FormShell`, `DocumentFormComponentSlots` and `GlobalFormComponentSlots`. `collectReferencedComponentKeys` now fills `forms`, so `npx dyrected generate:types` types `Register.componentKeys.forms` and the unused-registration warning covers forms.
  - Config diagnostics report an unknown `formShell` and non-string form keys (source `adminComponents`).
  - `@dyrected/admin/public` exports `DocumentContext`, `DYRECTED_DOCUMENT_KEY` and `buildDocumentFormApi` for hosts that embed the document context.

  **Upgrade notes**

  - `AdminFormComponentProps` changed shape: it is now `{ collection, mode, documentId?, presentation }`. Nothing in Dyrected consumed it before, so this only matters if you typed a placeholder against the old `{ id, readOnly }`.
  - The inline "Create" dialog on relationship fields now saves through the same pipeline as the relationship drawer. A failed save shows an error toast instead of only logging to the console, and a successful one shows a success toast.
  - The hooks and components are marked experimental.

### Patch Changes

- Updated dependencies [c8df2c9]
  - @dyrected/core@2.24.0
  - @dyrected/sdk@2.24.0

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

- 2dd2276: Operational views can now render documents with your own component, while Dyrected keeps the header, KPI metrics, search, pagination, selection, bulk actions and action dialogs.

  **For app developers**

  - **Add a custom layout.** Define a view with `layout: "custom"` and a `component` key, then register a component under that key in `components.viewLayouts`:

    ```ts
    defineView({
      slug: "seating",
      label: "Seating Chart",
      layout: "custom",
      component: "guests.seatingChart",
      options: { tableField: "tableNumber" },
      data: { fetchAll: true },
    });
    ```

  - **Read everything through a hook.** `useCollectionView()` gives you `documents`, `total`, `isLoading`, `pagination`, `sort`, `search`, `filters`, `selection`, `permissions` and `open()`. `useViewActions()` runs the view's actions and shows Dyrected's own confirm dialog and input form. `useGroupedDocuments(field)` groups documents with select and relationship labels resolved. The same three exist in `@dyrected/vue` as composables, with state as refs, and work with no manual `provide`.
  - **Save changes from your layout.** `updateDocument(id, patch)` updates optimistically and rolls back with an error toast if the server rejects the change. Hooks, access rules and validation still run.
  - **Load everything when you need to.** Set `data.fetchAll` to load up to 1,000 documents. Past that, the user sees a notice that the list was truncated.
  - **Safe fallback.** If the component key is not registered, the view shows a message with a **Show as table** button instead of a blank page.

  **Built-in layouts and custom layouts now share one foundation**

  - **Filters everywhere.** Custom layouts get the same filter bar as the table: search, per-field filters and match all/any. Table, kanban, cards and custom layouts now use one implementation, so a filter means the same thing in each.
  - **Slots see the documents.** Components registered in `beforeViewContent`, `afterViewHeader` and the other view slots now receive the documents the active layout loaded, and can call `useCollectionView()`. `documents` was always an empty list before.
  - **Replace a built-in layout.** Register a component under a built-in layout's name, such as `viewLayouts.kanban`, and views with that layout render it in Dyrected's shell, with the same hooks as a custom layout.
  - **One place that describes layouts.** The navigation customizer, the view header icon and the page's dispatch read a single layout registry. `gantt` still renders as a table.

  **For plugin and integration authors**

  - `ViewLayout` gains `"custom"`, and `@dyrected/core` exports `CustomViewConfig`, `CustomViewDataConfig`, `defineCustomView` and `CUSTOM_VIEW_FETCH_ALL_LIMIT`. Views serialized to the admin now carry `component`, `options` and `data`.
  - `@dyrected/admin/public` exports `ViewControllerContext`, `createViewController` and `DYRECTED_VIEW_KEY` for hosts that embed the controller. The controller is subscribable, like the form controller.
  - `npx dyrected generate:types` now includes custom layout components in `Register.componentKeys.viewLayouts`.

  **Upgrade notes**

  - No breaking changes. Existing layouts are untouched.
  - The hooks are marked experimental.
  - If a slot component checked `documents.length === 0` because the list was always empty, it will now see real data.
  - Built-in layouts no longer take `actions`, `onRunAction` and `isRunningAction` props. They read them from the view controller. Only code that rendered `TableLayout`, `KanbanLayout`, `CardsLayout` or `CalendarLayout` directly is affected, and none of them are public exports.
  - A custom view's `component` is required. `defineView` throws at config load if it is missing.

- ab95e13: Custom pages, view layouts and fields in React can now read and write documents with the editor's own permissions.

  **For app developers**

  - New `useAdminClient()` hook, exported from `@dyrected/react`. It returns the SDK client the admin is already signed in with, so a custom component can call `client.collection("orders").find(...)` or `.update(...)` without handling a token, and only sees what that editor is allowed to see.
  - It is different from `useDyrected()` in `@dyrected/react`, which gives a public site's client and needs its own `DyrectedProvider`. Calling `useDyrected()` inside the admin throws, because the admin does not mount that provider.
  - In Vue, `useDyrectedClient()` already returns the admin's client inside custom components, so nothing changes there.
  - The hook is marked experimental.

  **For integration authors**

  - `useAdminClient` is also exported from `@dyrected/admin/public`. It reads the admin's own context and throws a clear error outside the admin or before sign-in.

### Patch Changes

- 6e53782: Your own components inside the admin now keep their styles when your app uses Tailwind v4.

  **For app developers**

  - Before this fix, the admin's stylesheet beat Tailwind v4 utility classes on your own components rendered inside it, because Tailwind v4 puts utilities in a CSS layer and unlayered CSS always wins over layered CSS. A custom field, slot, page or view layout lost its `border`, `bg-*`, `font-bold`, `text-2xl`, `mb-4` and even `ring` or `shadow` classes. The admin now puts its element defaults in `@layer base`, so your classes apply as you wrote them.
  - You no longer need `!important`, inline styles or box-shadow tricks to draw a border inside a custom component.
  - The admin's own appearance is unchanged. Its `dy-*` classes are not layered and still take priority over those defaults.
  - Apps on Tailwind v3 or plain CSS are unaffected, since unlayered host styles already beat layered ones.

  **For integration authors**

  - The scoped reset, the heading, button and field defaults, and the `--tw-*` variable initialisers in `admin.css` are now inside `@layer base`. Layers are supported by all current browsers.
  - Rules that target admin classes, such as `.dy-admin-ui .dy-text-primary`, stay unlayered.

- 51ec5e0: The development warnings for custom components now actually appear in your app.

  **For app developers**

  - A custom component key that is not registered now shows a placeholder card and a console warning in development, as intended. The same applies to a registered component the schema never references, and to a custom view layout whose component key is missing, which now names the missing key in development.
  - These were switched on by Vite's `import.meta.env.DEV`, which Vite fixes when the admin package is built, so in your app they were always off. They now follow your own `NODE_ENV` and are silent in production builds.
  - The Nuxt `<DyrectedAdmin>` now accepts `warn-unused-components` and passes it through, so `:warn-unused-components="false"` works in Nuxt too.

  **For integration authors**

  - Do not use `import.meta.env.DEV` in code that ships in a library bundle and should follow the host's mode. The admin now has an internal `isDevelopment()` that reads `process.env.NODE_ENV`, which the host's bundler resolves.

- Updated dependencies [8c8c654]
- Updated dependencies [6d67088]
- Updated dependencies [2dd2276]
  - @dyrected/core@2.23.0
  - @dyrected/sdk@2.23.0

## 2.22.0

### Minor Changes

- - **Time-Bucket Grouping on Metric Cards & Sub-Metrics (Phase 3)**:
    - Added object-based `groupBy` support for date fields: `groupBy: { field: string, bucket: "day" | "week" | "month" | "year", limit?: number, orderBy?: "asc" | "desc" }`.
    - Dynamically slices dates into discrete intervals and expands into formatted bucket cards (e.g. `{{group.label}} Tastings` -> `Oct 10, 2026`).
    - Interactive drill-down: Clicking any time-bucket card applies an `isBetween` date interval filter to the active view layout.
    - Zero-N+1 performance: All bucket aggregates and filter conditions resolve in a single batched aggregation request.
  - **Period-over-Period Trend Deltas (Phase 4)**:
    - Added declarative `trend` configuration to `ViewMetric` and `ViewSubMetric`: `trend: { dateField: string, period: "previous_day" | "previous_week" | "previous_month" | "previous_year", invertColors?: boolean }`.
    - Calculates comparative period boundaries (`previous_day`, `previous_week`, `previous_month`, `previous_year`) and computes percentage changes with directional trend badges (`+X% ↑` / `-X% ↓`).
    - Added `invertColors: true` option for metrics where increases indicate risk (e.g. pending tasks, disputes, error counts), displaying positive deltas in rose/alert and negative deltas in emerald.
    - Supports trend deltas on both headline card metrics and individual sub-metric rows.
    - Fan-out optimization: Base values and comparative period aggregates are evaluated together within the single batched query.
  - **Interactive Quick-Filter Distribution Bars & Multi-Layout Compatibility**:
    - Segmented distribution bars with high-contrast luminance stepped palettes and harmonic tonal shading for dark/light modes.
    - Interactive sub-metric chips/tiles allowing click-to-filter drill downs across Table, Kanban, Cards, and Spreadsheet layouts.
    - High-cardinality handling: Top-N groups with an `"Other (X)"` popover drill-down.
  - **React State & Search Params Transition Fixes**:
    - Fixed circular state-searchParams loop on Kanban and Cards layouts preventing "Maximum update depth exceeded" errors when metric cards are toggled as quick-filters.

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.22.0
  - @dyrected/sdk@2.22.0

## 2.21.0

### Minor Changes

- cfc9cf9: - **Metric Scoping Architecture (`metricsScope` & `scope`)**: Added comprehensive filter scoping to operational view metrics and sub-metrics with three evaluation modes:
  - `"view"` (default): Evaluates against the view's persistent filter (`view.filter`), serving as a stable reference KPI unaffected by ephemeral table row filters.
  - `"filtered"`: Dynamically live-syncs with active table toolbar filters, column filters, and search queries.
  - `"collection"`: Evaluates across the entire collection, computing global lifetime totals regardless of view or table filters.
  - Hierarchical inheritance allows views to set `metricsScope`, individual metric cards to specify `scope`, and sub-metric rows to optionally override.
  - **Contextual Scope Icons on Metric Cards**: Added clean, subtle 12px status icons with tooltips (`Filter` for filtered, `Database` for collection, `Layers` for view) next to card headers and sub-metric rows, giving instant visual clarity on data boundaries.
  - **Dynamic Grouped Metrics (`groupBy`)**: Introduced declarative `groupBy` support on `ViewMetric` and `ViewSubMetric`:
    - **Dynamic Metric Cards**: Setting `groupBy: "field"` on a metric card dynamically expands into one metric card per distinct group (e.g. 10 communities $\rightarrow$ 10 cards) with templated labels (`{{group.label}}`, `{{group.value}}`) and group-scoped aggregations.
    - **Dynamic Sub-Metrics**: Setting `groupBy: "field"` on a sub-metric dynamically expands into $N$ breakdown rows in the footer of a single metric card.
    - **Automatic Group Discovery**: Automatically resolves group options for relationship fields (fetching related document titles and IDs), select/radio options, boolean fields, and scalar distinct values.
    - **Single Batched Aggregation**: Fans all dynamically expanded operations across cards, sub-metrics, and groups into a single batched database aggregation query (`client.collection(slug).aggregate(input)`), completely eliminating N+1 queries.
  - **Navigation Editor & Interactive KPI Builder**:
    - Full support in the Navigation Customizer (`ViewMetricsBuilder`) for configuring default view `metricsScope` (`"view" | "filtered" | "collection"`), card `scope`, and `groupBy` (supporting relationship, select, radio, boolean, and scalar fields).
    - Interactive click-to-edit on active KPI chips allowing live reconfiguration of metric labels, operations, target fields, format, colors, scope, and groupBy.
    - Added "Revert View" action in the Navigation Customizer to seamlessly discard personal overrides and restore codebase view definitions.
    - Enhanced `reconcileNavigation` in `@dyrected/core` to intelligently inherit new `metricsScope`, `scope`, `groupBy`, and `subMetrics` from codebase view definitions when sparse user preferences are present.
  - **Native Search Parameter in Operational Views**: Operational views (Table, Cards, Spreadsheet, Kanban) now forward toolbar search directly to the backend pagination endpoint via the `search` query parameter, ensuring performant full-text searches.

### Patch Changes

- Updated dependencies [cfc9cf9]
  - @dyrected/core@2.21.0
  - @dyrected/sdk@2.21.0

## 2.20.1

### Patch Changes

- c63f9c9: - **Where Operator `not` & Aliases (`ne`, `not_equal`, `notEquals`)**: Added support for `"not"` and related negation aliases in `parseSqlWhere` and `parseMongoWhere`, resolving unhandled operator errors. Supports scalar values (`!=`, `IS NOT NULL`), arrays (`NOT IN`), nested operator expressions (`NOT (...)`), and top-level `NOT`/`not` blocks (SQL `NOT (...)`, Mongo `$nor`).
  - **Where Sanitizer `NOT` Clause Preservation**: Updated `sanitizeWhereClause` and `coerceBooleanWhere` to preserve and recursively walk `NOT`/`not` blocks for boolean coercion and schema field sanitization.
  - **Admin Filter Builder & Formatter Support**: Added label and badge formatting support for `"not"` and `"ne"` in admin filter utilities.
- c60bef9: - **Relationship Filtering in Operational Views**: Added multi-select relationship filtering support to table and operational views via `DataTableRelationshipFilter`. Includes infinite scroll pagination for browsing and searching target collection records and a dedicated hydration query ensuring selected items never disappear or appear blank.
  - **Pinned "Selected" Section in Popover**: Pinned checked items into a dedicated "Selected" section at the top of the popover, keeping them accessible for unchecking even while searching or paging through other options.
  - **Descriptive Trigger Badges on Table Toolbar**: Updated the filter pill trigger badge to display the actual document titles for 1 or 2 items (e.g. `Author: Acme Corp` or `Author: Acme Corp, Beta Corp`) and count badges for 3+ items.
  - **Multi-Field Server Search for Relationships**: Broadened server-side search across candidate identifier fields (`displayField`, `name`, `title`, `email`, `slug`, `username`, `code`) matching with `OR` clauses.
  - **Avatars & Thumbnails in Filter Lists**: Added thumbnail and avatar rendering for visual upload collections and documents with media fields.
  - **Relationship Invert & Negation Operators**: Added support for `in` ("Is any of"), `not_in` ("Is not any of"), `isEmpty` ("Is empty"), and `isNotEmpty` ("Is not empty") operators in relationship filters.
  - **Zero-Flicker Relationship Title Display**: Added synchronous document caching and TanStack Query cache seeding to eliminate brief raw ID flashes when selecting relationship filter items.
  - **Multi-Select Filtering on `select`, `multiSelect`, and `relationship`**: Enabled multi-selection by default across all faceted filter types (`select`, `multiSelect`, `relationship`), allowing editors to filter by multiple choices simultaneously.
  - **Relationship Picker Selected Value Hydration**: Updated `RelationshipPicker` in document edit forms to hydrate existing selected IDs with a targeted query, preventing selected values from appearing blank when the referenced document is outside the first page of results.
  - **Date Filtering with Day Bounds & Dual Date Picker for "isBetween"**: Resolved issues where date filters previously failed to match records due to exact millisecond comparisons. Date filters now query against full-day boundaries (`gte: startOfDay, lte: endOfDay`), "isBetween" renders two dedicated date pickers (`Start date` and `End date`) and requires both values, and added "Is on or before" (`lte`) and "Is on or after" (`gte`) operators.
- Updated dependencies [c63f9c9]
  - @dyrected/core@2.20.1
  - @dyrected/sdk@2.20.1

## 2.20.0

### Minor Changes

- 282b113: feat(auth): polymorphic email transport, custom templates cascade, headless tokens, and admin template management

  - **Polymorphic email delivery:** support both direct HTML and external template IDs with dynamic variables (Postmark, Seamailer, SendGrid) without serializing payloads into fake HTML.
  - **Multi-tier template cascade:** DB overrides (`__email_templates`) -> Collection config (`collection.auth.email.templates`) -> Global config (`config.email.templates`) -> Core defaults.
  - **Collection action URLs:** configure `auth.urls.invite` and `auth.urls.resetPassword` per collection to keep end-users from being routed to `/admin`.
  - **Token lifecycle & safety:** hardened password safety checks for null/empty passwords returning 401 `PASSWORD_NOT_SET`, protected against double-acceptance, and added token superseding with `invitedAt`.
  - **Headless tokens & token verification:** support `sendEmail: false`, `createInviteToken`, `createPasswordResetToken`, and `GET /api/collections/:slug/tokens/verify` (SDK `client.collection(slug).verifyToken(token, type)`).
  - **Admin UI template editor:** live CodeMirror HTML editor, desktop/mobile iframe preview, variable chip insertion, external template ID mode, test email dispatch dialog, and revert-to-default capability.

### Patch Changes

- Updated dependencies [282b113]
  - @dyrected/core@2.20.0
  - @dyrected/sdk@2.20.0

## 2.19.0

### Minor Changes

- 4ec4767: Add built-in Trash & Retention system and audit/roles field helpers across core, admin, SDK, and framework integrations:

  - **Core Trash & Retention**: Move deleted documents to internal `__trash` collection with deterministic IDs, freeing unique keys and keeping read paths clean. Configurable retention periods with automatic `dyrected:trash-purge` task runner integration.
  - **Audit & Schema Field Helpers**: Add `defineCreatedAtField`, `defineUpdatedAtField`, `defineCreatedByField`, `defineUpdatedByField`, and `defineRolesField` (with customizable `adminRole` authorization).
  - **Admin UI**: Add collection-level and global `/trash` views, 8-second undo toast on delete, media library trash support, empty trash confirmation dialog, and conflict drawer for "Restore with changes".
  - **Ecosystem**: Add `client.trash()` in `@dyrected/sdk`, `useTrash` in `@dyrected/react` and `@dyrected/vue`, `dyrected doctor` trash & retention diagnostics in `@dyrected/cli`, and secret-protected cron endpoints in `@dyrected/next`.

### Patch Changes

- Updated dependencies [4ec4767]
  - @dyrected/core@2.19.0
  - @dyrected/sdk@2.19.0

## 2.18.1

### Patch Changes

- 6db29db: Fix operational workspace view action resolution and optional field null validation.

  - **Workspace view actions (`@dyrected/core`):** Support operational view actions defined inside `config.admin.navigation` (such as `defineWorkspace` views targeting a collection via `view.collection`, `item.collection`, or `addToCollection`). `runViewAction` and action route registration now search both `collection.views` and all matching workspace views, preventing `Action "<action>" was not found in view "<viewSlug>"` errors.
  - **Optional field null validation (`@dyrected/admin`):** Updated `buildSchemaShape` so optional fields accept `null` (`.nullable().optional().or(z.literal(""))`), resolving spurious `Expected string, received null` validation errors when saving existing records with null database values.

- Updated dependencies [6db29db]
  - @dyrected/core@2.18.1
  - @dyrected/sdk@2.18.1

## 2.18.0

### Minor Changes

- 97f4d7b: Add transactional write hooks and exact money handling. Collections can define `hooks.beforeCommit`, which runs inside the write transaction with a writable `tx` so secondary writes commit or roll back with the document. Workflow transitions can define `onTransition`, run inside the transition transaction and given an optional request `input`. Fields accept `immutable: true`, which rejects any update that changes the value. The new `money` field (`defineMoneyField`) stores integer minor units, validates them on write, maps to `BIGINT` in SQL adapters, and is edited and displayed in major units in the Admin.
- 0b70f62: Add view filter builder to navigation customizer. Enables configuring visual and raw JSON where-clause filters for collection subviews directly from the admin UI with schema field introspection, operator presets, and type coercion.

### Patch Changes

- 5ab8e4f: Fix collection-level `actions` not appearing in the admin, and fix invite and password-reset links. `/api/schemas` now includes root-level `collection.actions`, so `displayAction` items on a detail view resolve instead of showing "Action not found". Invite and reset emails now link to the admin UI instead of the site URL. The base URL comes from the new `admin.adminUrl` option, then the `DYRECTED_ADMIN_URL` env var, then the page the admin is running on, then `/admin`, and relative values resolve against the request origin. The invite dialog's "Copy" field now shows the full invite link with its token.
- c9f015d: Fix bugs found by running the adapter contract suite against live databases. Postgres atomic `increment`/`decrement` no longer fails with "multiple assignments to same column data", and conditional `where` updates by id no longer collide on parameter numbers. MySQL and Postgres unique and compound indexes on collections with long names are now created (over-long index names are shortened with a stable hash instead of being silently rejected, which left `unique` unenforced). MongoDB compound indexes no longer fail when `sparse` is unset. The `money` field also gets its numeric list filter in the Admin.
- Updated dependencies [5ab8e4f]
- Updated dependencies [b3eefea]
- Updated dependencies [1f0979c]
- Updated dependencies [c9f015d]
- Updated dependencies [6e18768]
- Updated dependencies [97f4d7b]
- Updated dependencies [02f1757]
- Updated dependencies [cc65f29]
  - @dyrected/core@2.18.0
  - @dyrected/sdk@2.18.0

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

### Patch Changes

- Updated dependencies [604a872]
  - @dyrected/core@2.17.0
  - @dyrected/sdk@2.17.0
  - @dyrected/knowledge@0.5.0

## 2.16.0

### Patch Changes

- 3456e3d: Align drawer saves with edit-page mutation pipeline and parent query invalidation:

  - Unify drawer mutations across `JoinField` and `DetailRepeatComponent` via a shared `drawerSavePipeline`.
  - Support password changes (`oldPassword`, `newPassword`, `confirmPassword`) from drawers using `client.changePassword(...)`.
  - Immediately seed React Query document detail caches upon mutation for zero-flicker UI updates.
  - Optimistically update parent join lists and caches (`["join", target, onField, parentDocId]`).
  - Thoroughly invalidate parent document queries (`detail` and `entry`), parent collection list queries, and relation join queries so parent pages update immediately without manual page reload.
  - Trigger parent query invalidations when executing custom actions in drawer views via `onActionSuccess`.
  - Provide standardized success and error notifications matching edit-page conventions.

- Updated dependencies [89a696c]
  - @dyrected/core@2.16.0
  - @dyrected/sdk@2.16.0

## 2.15.0

### Minor Changes

- ff5c357: Detail View drawers, workflow actions, and list config improvements:

  - Join field rows (on the edit page) and detail-repeat rows (on the read-only Detail View) now open into a side drawer showing that row's own collection's Detail View config when it has one (falling back to the edit form otherwise), with a view/edit toggle and prev/next navigation between the already-loaded rows.
  - Auto-generated Detail View schemas now render join fields as a table instead of badge pills, and table-layout repeat fields no longer duplicate field labels already shown in the column header.
  - New `collection.actions` (`defineAction`/`displayAction`) let a collection define workflow actions that run against a single document independent of any view, rendered in the Detail View's header toolbar and/or inline via `displayAction(name)` — backed by a new view-less `POST /api/collections/:slug/actions/:action` route and a `client.collection(slug).runCollectionAction()` SDK method.
  - New `collection.admin.filter` / `sort` / `metrics` / `groupBy` apply directly to a collection's default list view, without needing to define a separate `views` array and mark it as the default.
  - Inline-editable Detail View fields now show their edit affordance by default on mobile instead of only on hover.

### Patch Changes

- Updated dependencies [ff5c357]
- Updated dependencies [85a2ec4]
  - @dyrected/core@2.15.0
  - @dyrected/sdk@2.15.0

## 2.14.0

### Minor Changes

- 53569d2: **Auth: configurable session token lifetime and reusable server auth helpers**

  Session JWTs are no longer fixed at 7 days. Set `auth.tokenExpiration` on any auth collection using `jose` `setExpirationTime` values:

  ```ts
  auth: {
    tokenExpiration: "12h",
  }
  ```

  The configured lifetime applies to login, first-user registration, invite acceptance, token refresh, and external-provider admin SSO. Password-reset (`1h`) and invite (`7d`) purpose tokens stay fixed.

  **Reusable auth helpers from `@dyrected/core/server`**

  The same token, session, password, and email helpers Dyrected uses internally are now exported for custom endpoints and hooks:

  - Tokens: `signCollectionToken`, `verifyCollectionToken`, `decodeCollectionToken`, `resolveSessionTokenExpiry`
  - Sessions: `issueAuthSessionToken`, `getAuthSession`, `revokeAuthSession`, `revokeAllAuthSessions`
  - Passwords: `hashPassword`, `verifyPassword`
  - Email: `sendEmail`, `buildResetPasswordEmail`, `buildInviteEmail`, `buildWelcomeEmail`, `buildPasswordChangedEmail`

  **Admin: resizable navigation sidebar**

  The desktop admin menu can now be resized by dragging its right edge, mirroring the AI assistant panel. Double-click resets to the default width. The width persists to the `layout:admin:sidebar-width` global preference with localStorage as the instant cache and offline fallback.

### Patch Changes

- Updated dependencies [53569d2]
  - @dyrected/core@2.14.0
  - @dyrected/sdk@2.14.0

## 2.13.6

### Patch Changes

- fc52534: **Type Safety: Enforce Required Field Properties**

  Added compile-time type safety for field configuration to catch configuration errors at build time instead of runtime:

  ### Field Type Improvements:
  - **JoinField**: `collection` and `on` are now required
  - **RelationshipField**: `relationTo` is now required
  - **ImageField**: `relationTo` is now required
  - **ObjectField**: `fields` is now required
  - **ArrayField**: `fields` is now required
  - **BlocksField**: Requires either `blocks` or `blockReferences`

  ### Action & Workflow Improvements:
  - **ActionConfig**: Now enforces that either `mutation` or `handler` (or both) is provided via union type
  - **ViewLayout Types**: Layout-specific types enforce required fields:
    - Kanban views require `groupBy`
    - Calendar views require `dateField`
    - Gantt views require `startDateField` and `endDateField`

  ### DefaultValue Type Safety:
  - `defaultValue` now matches the field's value type (e.g., multiSelect requires `string[]`, not `string`)

  ### Collection Slug Inference (NEW):
  - Added `ExtractCollectionSlugs<T>` helper type to extract valid collection slugs from config
  - Added `defineTypedRelationshipField<ValidSlugs>()` - type-safe relationship fields
  - Added `defineTypedImageField<ValidSlugs>()` - type-safe image fields
  - Added `defineTypedJoinField<ValidSlugs>()` - type-safe join fields
  - These builders validate `relationTo` and `collection` against available slugs at compile time

  ```tsx
  type ValidSlugs = ExtractCollectionSlugs<typeof collections>;

  // ✅ Valid - 'posts' exists in collections
  defineTypedRelationshipField<ValidSlugs>({
    name: "author",
    relationTo: "users", // Type-checked!
  });

  // ❌ Invalid - 'potss' doesn't exist
  defineTypedRelationshipField<ValidSlugs>({
    name: "author",
    relationTo: "potss", // TypeScript error!
  });
  ```

  ### Documentation:
  - Added guidance that workflow transition `from`/`to` fields should reference defined state names
  - Clarified that select/multiSelect/radio fields should include options configuration

  ### Bug Fixes:
  - Fixed `r.map is not a function` runtime error in admin collections by enforcing multiSelect defaultValue types
  - Fixed `admins` and `investors` collections to use correct array-typed defaultValues

  These changes improve developer experience by surfacing configuration issues at compile time through TypeScript's type system, reducing debugging time and preventing production issues.

- Updated dependencies [fc52534]
  - @dyrected/core@2.13.6
  - @dyrected/sdk@2.13.6

## 2.13.5

### Patch Changes

- 9edddd0: - Normalize `role` and `roles` fields across core auth middleware and admin auth to allow interchangeable use.
  - Return collection slug in `GET /me` response to ensure user context collection is always populated.
  - Fix route access guard in `EditEntryPage` to check `canCreate` on creation routes instead of incorrectly checking `canRead`.
  - Synchronize token authentication with the client on startup and invalidate schemas cache on login/logout so permission rules refresh immediately.
  - Fix TypeScript type-narrowing on uploaded file preview in `EditEntryPage`.
- Updated dependencies [9edddd0]
  - @dyrected/core@2.13.5
  - @dyrected/sdk@2.13.5

## 2.13.4

### Patch Changes

- 7bff5af: Resolve Rolldown CommonJS interop error in lazy-loaded `RichTextEditor` chunk by shimming `use-sync-external-store` to native React 18/19 hooks, and inject a browser `window.require` fallback for `react` and `react-dom` in `@dyrected/admin` and `@dyrected/vue`.
- Updated dependencies [7bff5af]
  - @dyrected/core@2.13.4
  - @dyrected/sdk@2.13.4

## 2.13.3

### Patch Changes

- 8b23653: - Bundle all admin UI implementation dependencies into pre-compiled ESM to eliminate Vite runtime dependency discovery and page reloads.
  - Lazy-load AI SDK dependencies and add `@vercel/oidc` browser shim to eliminate Vite CommonJS export errors.
  - Hide AI lip trigger when no AI config is specified.
  - Fix relative ESM import extension for `loadConfig` and add `jiti` dependency to `@dyrected/nuxt`.
- Updated dependencies [8b23653]
  - @dyrected/core@2.13.3
  - @dyrected/sdk@2.13.3

## 2.13.1

### Patch Changes

- 0b4d4cb: - **MySQL Adapter Feature Parity & Resilience (`@dyrected/db-mysql`)**:

  - **Concurrent Schema Migration Safety**: Added in-memory `tableLocks` mutex and lifecycle table cache to prevent concurrent requests from firing duplicate `ALTER TABLE` queries during initialization.
  - **Duplicate Field Tolerance**: Caught `ER_DUP_FIELDNAME` (errno `1060`) and duplicate column errors silently during concurrent column promotion.
  - **AI Chat Storage Provisioning**: Auto-created `_dyrected_ai_threads` and `_dyrected_ai_messages` internal tables with indexes and cascading foreign keys on boot, bringing MySQL to parity with Postgres.
  - **Promoted Field Types & Backfilling**: Added `DATETIME(3)` column type support for `date`/`datetime` promoted fields and added automatic backfill from JSON `data` into newly promoted SQL columns.
  - **Connection Resilience & Retries**: Added default keep-alive (`enableKeepAlive: true`, `10000ms`), connection timeout (`20000ms`), exponential backoff retries on pool initialization, and exposed `poolOptions` in `MysqlAdapterConfig`.
  - **Global Pool Caching**: Cached MySQL connection pool on `globalThis` (`getSharedMysqlClientCache`) and exported `closeAllMysqlClients()` to prevent connection exhaustion during Next.js/Nuxt HMR.
  - **Column Inspection Caching**: Replaced repetitive `SHOW COLUMNS` queries on every CRUD/aggregate call with an in-memory `tableColumnsCache`.

  - **Configurable Superuser Role (`@dyrected/core`, `@dyrected/admin`)**:

    - Added `adminRole?: string` to `AuthConfig` interface.
    - Added `getAdminRoleForCollection` and `isUserAdmin` helper utilities in `@dyrected/core`.
    - Updated `/first-user` setup endpoint to inspect the collection's configured `adminRole` and `roles` field options, automatically selecting the appropriate superuser role instead of hardcoding `'admin'`.
    - Decoupled hardcoded `'admin'` checks across routes, controllers, and Admin UI to recognize configured admin roles alongside `'super_admin'` and `'admin'`.

  - **Nuxt Config Loading via `jiti` (`@dyrected/nuxt`)**:

    - Replaced the static top-level ESM `import` in the generated Nitro plugin with dynamic `loadDyrectedConfig` (via `jiti` with `esmResolve: true`), natively supporting extensionless TypeScript imports and path aliases at initial boot.

  - **Safe Package Publishing & Workspace Protocol Protection (`dyrected`, `scripts/publish-packages.mjs`)**:
    - Replaced native `npm publish` with `pnpm publish --no-git-checks` so internal `workspace:^` dependencies are automatically resolved into concrete published semver versions.
    - Added an automated pre-publish assertion (`assertNoRawWorkspaceDeps`) that verifies package tarballs before upload and immediately aborts if any raw `"workspace:"` string is present in the distribution manifest.

- Updated dependencies [0b4d4cb]
  - @dyrected/core@2.13.1
  - @dyrected/sdk@2.13.1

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

### Patch Changes

- Updated dependencies [e950c6e]
- Updated dependencies [d96440d]
  - @dyrected/core@2.13.0
  - @dyrected/sdk@2.13.0
  - @dyrected/knowledge@0.4.3

## 2.12.0

### Minor Changes

- e601008: - **Digital Asset Management (DAM)**: Added folder hierarchy tree with desktop sticky sidebar and mobile pill carousel, Move to Folder modal, in-place asset replacement, MIME type filter chips, and full-width `MediaLibraryDialog`.
  - **Focal Point & Smart Cropping**: Integrated focal point picker in Media Inspector with automatic CSS `object-position` calculations in `<DyrectedMedia>` and dynamic CDN crop parameters in Cloudinary/API transformations.
  - **Spreadsheet Grid Cell Editors**: Added full in-cell editing for select, multi-select, link, date/datetime, media/image, and relationship pickers.
  - **Action Dialog & Form Engine Parity**: Added async hook support, `setValue(fieldName, value)` sibling mutation support, functional `defaultValue: ({ doc, docs, user }) => ...` serialization/client-evaluation, and unified document context across action dialog modals and collection forms.
  - **Sticky Table Headers & Mobile Scroll Container**: Consolidated table view scrolling into a single unified scroll container with pinned sticky header rows and sticky selection checkbox columns for smooth vertical and horizontal navigation on desktop and mobile.

### Patch Changes

- Updated dependencies [cdc2abe]
- Updated dependencies [e601008]
  - @dyrected/core@2.12.0
  - @dyrected/knowledge@0.4.2
  - @dyrected/sdk@2.12.0

## 2.11.0

### Minor Changes

- e0246ed: Support dynamic and JEXL `defaultValue` evaluation, `admin.hooks.onChange` live reactivity, `admin.hooks.options` cascading dropdowns, and `admin.condition` visibility inside `ActionFormDialog` and `FormEngine`.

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
- Updated dependencies [e0246ed]
- Updated dependencies [0ecdf5c]
  - @dyrected/core@2.11.0
  - @dyrected/sdk@2.11.0

## 2.10.1

### Patch Changes

- 558341d: - Support `submitLabel` on operational view actions to customize the modal submit/run button text.
  - Automatically prefill action modal forms with the target document's current field values when executing row actions.
  - Normalize logical operators (`AND`/`and`, `OR`/`or`) case-insensitively in `where-sanitizer`.
  - Apply schema default values on `create()` before persisting to the database.
  - Strictly type operational view filters as `WhereClause | string`.
  - Add thorough JSDoc documentation across all operational view types and interfaces.
  - Add architecture specs for `npx dyrected doctor` diagnostics and multi-adapter automatic field promotion.
- 2720377: - Added type-safe `when` declarative condition and expression builder to `@dyrected/sdk` and `@dyrected/core`.
  - Added framework parity for `useDyPath()` and `useDyPathHelper()` in `@dyrected/vue` and auto-imported in `@dyrected/nuxt`.
  - Enhanced CLI `upgrade` command to automatically refresh `.dyrected/ai-rules.md` with the latest canonical rules when upgrading packages.
  - Added Marketing Site Page Builder Architecture, Array Field Object Shape Contract, and Type Synchronization Workflow to `@dyrected/knowledge` prompt templates and AI rules.
  - Added `/docs/[...slug]` legacy catch-all redirect route in documentation.
- Updated dependencies [558341d]
- Updated dependencies [2720377]
  - @dyrected/core@2.10.1
  - @dyrected/sdk@2.10.1
  - @dyrected/knowledge@0.4.1

## 2.10.0

### Minor Changes

- 55d71f7: - **Aggregate Engine Expansion (`countDistinct`, `distinct`, `groupBy`)**:

  - Added support for `countDistinct` (`{ countDistinct: "fieldName" }`) to count unique non-null values in a single database query.
  - Added support for `distinct` (`{ distinct: "fieldName" }`) to extract unique non-null values without loading full documents.
  - Added grouped aggregation support via `groupBy` parameter (`?groupBy=<field>` or `{ groupBy: "field", aggregates: { ... } }`) returning per-group metric breakdowns with automatic `"__unassigned__"` sentinel handling for missing/null values.
  - Implemented cross-adapter parity for all aggregation operations across PostgreSQL, SQLite, MySQL, and MongoDB.
  - Updated live OpenAPI specification (`/api/openapi.json`) and Swagger documentation with complete aggregate schemas and response types.

  - **Grouped Views & Admin UI Performance Optimization**:
    - Replaced client-side document group extraction with native single-query database aggregations in grouped Table, Kanban, and Spreadsheet views, eliminating $N+1$ query waterfalls and reducing database roundtrips.
    - Deduplicated schema queries across `AdminShell`, `OperationalViewRoute`, and dashboard pages by utilizing cached context schemas.
    - Added `defaultView` collection configuration support with automated route redirection and clean sidebar submenu rendering.

### Patch Changes

- 7cbb3cd: - **Filter Join Operator**: Support `AND` / `OR` toggle in toolbar and URL parameters (`joinOperator=and|or`) for inter-column filter combinations in operational views.
  - **Action Dialog Document Context**: Pass target document/row context (`doc`, `docs`, `record`, `row`, `data`, `formData`) into action form dialogs, `FieldRenderer`, and custom field components.
  - **View Features & Action Ordering**: Properly serialize and respect `view.features` (`edit`, `delete`, `duplicate`) and custom `actionOrder` in operational view action menus and table columns.
- Updated dependencies [55d71f7]
- Updated dependencies [7cbb3cd]
  - @dyrected/core@2.10.0
  - @dyrected/sdk@2.10.0

## 2.9.0

### Minor Changes

- bc9a2c7: Promote operational table to canonical list view:

  - **Default view synthesis in `getSchemas`**: `resolveSchemas` (`DyrectedProvider`) now synthesizes a `list` view (`layout: table`, columns from `admin.defaultColumns` or first 5 display fields) for collections without explicit `views`, so every collection has a table workspace and `CollectionRoute` can render without redirect.
  - **Standardized preference keys**: Column, view-mode, and toolbar keys now use `layout:collections:${slug}:list` for the default view and `layout:collections:${slug}:view:${viewSlug}[:variant|:mode|:toolbar]` for named views (variant suffix for `cards`/`kanban`). Reads fall back to legacy keys (`view-pref:`, `view-mode:`, `view-columns:`, `view-toolbar:`) and migrate on next save.
  - **CollectionRoute (Option B)**: `/collections/:slug` now renders `OperationalViewPage` directly with the first (synthesized) view instead of `CollectionListPage` (`list-view-v1`). `list-view-v1.tsx` is deprecated (kept for reference). Media collections still render `MediaPage`.
  - **URL compat shim**: Legacy `?where=<json>` (FilterBuilder) and `?search=<term>` params are merged into the view's `filter` (`mergeFilters` / `contains` on first searchable field) so old shared links keep working.
  - **Slot aliasing**: `admin.components.beforeList` → `beforeViewHeader`, `beforeListTable` → `beforeViewContent`, `afterListTable`/`afterList` → `afterViewContent` are now rendered via `AdminComponentSlot` with a stubbed `CollectionListSlotProps` so existing `collectionList` slot consumers continue to mount inside operational views. `collectionView` slots remain primary.

  `list-view-v1.tsx` is marked `@deprecated` and will be removed in a future minor.

- a484857: Operational Views: `defineView` / `defineAction` configuration helpers, view-aware admin sidebar and routing, table, kanban, calendar, cards (with multi-image carousels and edge-to-edge covers), and spreadsheet layouts, summary metric stat cards backed by the aggregation engine, an actions runner that resolves declarative mutations (`now()`, `input.*`, `doc.*`) or self-hosted handlers through the lifecycle-hook pipeline, and 4 new recipes in `@dyrected/knowledge`.

### Patch Changes

- 019a890: - **Where Operator Aliases (`greater_than`, `less_than`, etc.)**: Added support for verbose operator names in `parseSqlWhere` and `parseMongoWhere` (`greater_than`, `less_than`, `greater_than_equal`, `greater_than_or_equal`, `less_than_equal`, `less_than_or_equal`, `like`), resolving HTTP 500 errors on Detail View adjacent record navigation queries (Previous / Next document buttons).
  - **Core Jexl Pre-bundling**: Pre-bundled `jexl` into `@dyrected/core` to prevent Vite and browser runtime CJS default export errors across consumer applications.
  - **Public/Default Preferences Read**: Allowed `GET /api/preferences/:key` to use `optionalAuth`, enabling unauthenticated clients (e.g. login screen, theme initialization) to retrieve global preferences and default fallback values without throwing 401 Unauthorized errors. Mutations (`PUT`, `DELETE`) remain protected.
  - **Media Library Clipboard Paste & Progress Indication**: Added global clipboard paste support (`⌘V` / `Ctrl+V`) to `MediaLibraryDialog` with auto-switch to the Upload tab, live upload progress display, toast feedback notifications, and discoverability shortcut badges.
- Updated dependencies [a484857]
- Updated dependencies [019a890]
  - @dyrected/core@2.9.0
  - @dyrected/sdk@2.9.0
  - @dyrected/knowledge@0.4.0

## 2.8.3

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.8.3
  - @dyrected/sdk@2.8.3

## 2.8.2

### Patch Changes

- Enhance Detail Views with inline editing, custom component resolution, and dynamic presentation options:

  - **Custom Component Resolution**: Resolve custom Detail View components directly from runtime `DyrectedContext` and `<DyrectedAdmin :components="..." />` in Vue/Nuxt and React/Next.js.
  - **Inline Field Editing**: Support `editable: true` on `displayField()` with interactive inputs, immediate SDK mutations, and save/cancel micro-interactions.
  - **Dynamic Badge Presentation**: Support `badgeColors` with named palettes, hex codes, Tailwind classes, and wildcards on `displayField` and `displaySection`.
  - **Media Previews**: Render uploads and media relationships seamlessly in Detail Views using `DyrectedMedia` with aspect ratio, alignment, and object-fit constraints.
  - **Adjacent Record Stepper**: Add header and footer stepper controls to navigate smoothly between previous and next records in the active collection.
  - **JEXL Visibility Context**: Pass full document properties to visibility evaluation context for robust conditional rendering.

- Updated dependencies
  - @dyrected/core@2.8.2
  - @dyrected/sdk@2.8.2

## 2.8.1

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
  - @dyrected/knowledge@0.3.1
  - @dyrected/sdk@2.8.1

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

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.8.0
  - @dyrected/sdk@2.8.0
  - @dyrected/knowledge@0.3.0

## 2.7.1

### Patch Changes

- 93b38db: - Scoped split-pane edit page width calculation exclusively to desktop screen breakpoints, preventing form compression on mobile viewports
  - Replaced zero-based index array warnings with human-readable collection and field slug names in CLI `sync:schema` outputs
  - Added direct documentation links to CLI schema sync warning messages and core config validation outputs
  - Added comprehensive built-in Jexl helper utility functions (`slugify`, `lower`, `upper`, `trim`, `capitalize`, `truncate`, `readingTime`, `wordCount`, `replace`, `startsWith`, `endsWith`, `now`, `today`, `formatDate`, `addDays`, `diffDays`, `isPast`, `isFuture`, `includes`, `join`, `first`, `last`, `compact`, `unique`, `length`, `round`, `clamp`, `default`, `coalesce`, `isEmpty`, `get`) across `@dyrected/core`, `@dyrected/admin`, and CLI declarative validation
- Updated dependencies [93b38db]
- Updated dependencies
  - @dyrected/core@2.7.1
  - @dyrected/sdk@2.7.1

## 2.7.0

### Minor Changes

- 350345b: Add controlled admin theme support so host apps can drive the admin theme and receive theme changes back through the public admin API. This also fixes the admin theme provider initialization so it does not access refs during render.

### Patch Changes

- cc1a8d3: - Added dark mode SVG logo asset and theme-aware fallback rendering in `admin-shell`
  - Migrated Nuxt example component config access to `useRuntimeConfig`
  - Transitioned default live preview mode to `postMessage` across prompt templates, skills, documentation, and recipes
  - Updated Dyrected configuration, environment integration, and content modeling rules for rich text and tabbed admin layouts
  - Modularized and consolidated prompt generation logic, AI rules, and shared rule templates
- Updated dependencies [cc1a8d3]
  - @dyrected/knowledge@0.2.16
  - @dyrected/core@2.7.0
  - @dyrected/sdk@2.7.0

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

- Updated dependencies [be3da3f]
- Updated dependencies [b84943e]
  - @dyrected/core@2.6.4
  - @dyrected/sdk@2.6.4

## 2.6.3

### Patch Changes

- 2fb03eb: Polish the admin editing experience with better loading and layout behavior.

  - replace branded and text-only loading states with skeleton loaders across bootstrap, collections, globals, dashboard, and media views
  - add professional not-found states for missing collections, globals, routes, and missing edit entries after loading resolves
  - keep the desktop sidebar pinned to the viewport while the main content scrolls independently
  - remove the nested media-page scroll container so the page uses a single parent scroll area
  - debounce admin list and media search while keeping existing results mounted so only the results region refreshes during server-side search
  - add a draggable desktop split view for resizing the live preview and form editor on collection edit pages
  - make rich text editor prose respect dark mode typography tokens
  - use configured global `admin.icon` values in the global edit header
  - @dyrected/core@2.6.3
  - @dyrected/sdk@2.6.3

## 2.6.2

### Patch Changes

- d99e703: Add controlled theme props to `DyrectedAdmin` across the admin and framework wrappers:

  - `theme` sets the preferred admin theme to `system`, `light`, or `dark`.
  - `systemTheme` supplies the currently resolved system theme for React and Next hosts.
  - `onThemeChange` lets embedded admin theme controls update host-managed theme state in React and Next.
  - Nuxt and Vue wrappers expose the same controlled theme surface through `theme`, `system-theme`, and `on-theme-change`.

  This makes it possible for host apps to keep one shared dark and light mode preference while the embedded admin stays in sync.

- e15d27b: Dogfood the public admin controller APIs inside the built-in UI:

  - Move `MediaLibraryDialog` onto `useMediaLibrary` for internal library loading, paging, and selection state.
  - Use the public field/form APIs inside the built-in form renderer so nested field state flows through `useField` and `useDyrectedForm`.
  - Replace manual nested path string building in array, block, form, and nested-editor internals with the exported path helpers.
  - Align internal nested field targeting with full field paths, improving consistency with the public custom-field contract.

- 637b9b2: Implemented the framework-level public API first, which was the right prerequisite for docs.
  Added a framework-level public API across the admin, React, and Vue packages.

  - `@dyrected/admin` now ships a side-effect-free public entrypoint for controllers, helpers, and React admin primitives, without pulling in the admin app entry or its CSS.
  - `@dyrected/react` now exposes the intended top-level admin and media hooks, and re-exports the form, field, and theme React APIs from the admin public surface.
  - `@dyrected/vue` now exposes first-class composables for admin schemas, media flows, forms, fields, and theming, and includes a Vue module shim so plain TypeScript validation works.

- 1eb9525: Add a reusable public form and field API foundation to `@dyrected/admin`:

  - Introduce framework-agnostic form and field controllers:
    - `createDyrectedFormController`
    - `createDyrectedFieldController`
  - Add React adapters for the shared controller layer:
    - `DyrectedFormProvider`
    - `DyrectedFieldPathProvider`
    - `useDyrectedForm`
    - `useField`
  - Publish custom field component prop/context types so host apps can build `admin.component` field overrides against a stable contract.
  - Export form utility helpers (`buildSchemaShape`, `buildDefaultValues`, `getFlatErrors`, `formatPath`, `resolveContainerPath`) for advanced custom form surfaces.
  - Keep the existing admin form engine on `react-hook-form` internally while syncing its state into the shared controller layer so public consumers and built-in forms use the same source of truth.

- ae674d9: Add a reusable public media API foundation to `@dyrected/admin`:

  - Introduce framework-agnostic media controllers for uploads, URL imports, and media library state:
    - `createMediaUploadController`
    - `createMediaURLController`
    - `createMediaLibraryController`
  - Refactor the React media hooks to become adapters over the shared controller layer:
    - `useMediaUpload`
    - `useMediaURL`
    - `useMediaLibrary`
  - Keep `useAddMediaFromUrl` as a backward-compatible alias while shifting the preferred public naming to `useMediaURL`.
  - Export the new media controllers, React hooks, and supporting media utilities from `@dyrected/admin` so host apps can build custom media interfaces without reimplementing ingestion logic.
  - Preserve the existing admin media experience by keeping `MediaLibraryDialog`, `MediaPicker`, and `MediaPage` on the same controller-backed upload and URL import pipeline.

- e467cb2: Extend the public admin API with theme controller support and field-path ergonomics:

  - Introduce `createAdminThemeController` as a framework-agnostic theme state foundation for React, Vue, and other host apps.
  - Export the public React theme adapter surface:
    - `AdminThemeProvider`
    - `AdminThemedRoot`
    - `useAdminTheme`
  - Export pure theme helpers:
    - `resolveAdminTheme`
    - `adminThemeClassName`
    - `getSystemAdminTheme`
  - Add higher-level nested field path helpers for custom field authors:
    - `normalizeFieldPath`
    - `getFieldPathSegments`
    - `joinFieldPath`
    - `getParentFieldPath`
  - Extend `useField` with object/array convenience helpers so nested custom fields can work with child and item paths without hand-building dot-path strings.
  - Document the controller-first public API pattern in `packages/admin/docs/public-controller-pattern.md`.

- 80b8942: Refine workflow action behavior in the admin collection editor:

  - Prefer `Save draft` as the primary workflow button when an entry is currently in a published workflow state.
  - Keep unpublish-style workflow transitions out of the primary button and available from the workflow dropdown instead.
  - Preserve normal forward workflow transitions as the primary action for non-published entries.
  - Remove the workflow comment dialog's effect-based local state reset to satisfy React Hooks lint rules without changing the required-comment flow.

- 70e570b: Overhaul media library upload experience with a unified media ingestion pipeline and non-technical storage notices:
  - Add multi-file drag-and-drop dropzone with live byte-level upload progress queue in `MediaLibraryDialog`.
  - Unify file ingestion across `MediaLibraryDialog`, `MediaPicker`, and `MediaPage` using `useMediaUpload`.
  - Add client-side Canvas API image compression (`compressImage`) capping long edges to 2048px before network transfer.
  - Add safe upload collection resolution (`resolveActiveMediaCollection`) falling back to `"media"` for non-upload collections.
  - Optimize URL media import pipeline with 0-byte bandwidth transfer for YouTube/Vimeo embeds and direct remote video CDN links, with client-side fetch and CORS fallbacks for direct images.
  - Add semantic source classification and visual badges (`getMediaSourceInfo`) for internal vs external media items across grid, list, and detail views.
  - Add non-technical, user-friendly `StorageNotConfiguredNotice` banner on `MediaPage` and `MediaLibraryDialog` when media storage is not configured.
  - Add "Media storage is not set up" alert item to the Dashboard "Needs attention" section when an upload collection exists without a configured storage provider.
  - Catch `Storage not configured` errors gracefully across upload forms and format them into clear instructions asking the user to contact their developer.
- 637b9b2: Rewrite the public API docs around end-user goals instead of internal architecture.

  - Rework the overview for hooks and composables so it starts from the jobs developers are trying to get done, such as media uploads, media picking, document editing, custom fields, and theme-aware shells.
  - Add focused documentation pages for media, form and field, and theme APIs in `apps/docs`, with practical guidance for custom components, dashboards, and host apps rather than framing them only as admin internals.
  - Keep the lower-level controller layer documented only as supporting context, while steering most readers toward the public React hooks in `@dyrected/react` and Vue composables in `@dyrected/vue`.
  - @dyrected/core@2.6.2
  - @dyrected/sdk@2.6.2

## 2.6.1

### Patch Changes

- b011a89: Improve workflow editing UX in the Admin for workflow-enabled and `drafts: true` collections. Editors now get faster transition actions in the entry header and list view, clearer live-vs-draft status messaging, desktop labels for header action buttons, and a manual "save draft" fallback alongside workflow transitions.

  Add workflow-aware draft autosave config to collection admin options with `admin.autosave` and `admin.autosaveDelayMs`. Workflow-enabled collections now default to autosaving draft revisions without changing the published snapshot, while projects can still disable autosave per collection when they need explicit manual saves.

- Updated dependencies [b011a89]
  - @dyrected/core@2.6.1
  - @dyrected/sdk@2.6.1

## 2.6.0

### Minor Changes

- 42f007b: Add typed collection search config and backend-powered admin search across core, admin, and SDK.

  Improve admin document titles and list cell rendering for relationship, object, and array values, including nested relation title chains and nested field `admin.useAsTitle`.

  Add join-field admin actions to show or hide `Create new` and `View all`, with `View all` opening the related collection list pre-filtered by the join relationship.

### Patch Changes

- Updated dependencies [42f007b]
  - @dyrected/core@2.6.0
  - @dyrected/sdk@2.6.0

## 2.5.65

### Patch Changes

- 812fef0: - Keep the edit-form change-password section inside the default tab when a collection has multiple tabs.
  - Populate nested join fields when the requested depth budget allows it, while leaving them unpopulated when depth is exhausted.
  - Reuse a shared Postgres client per connection URL so repeated adapter construction in dev servers does not exhaust database connections.
- Updated dependencies [812fef0]
  - @dyrected/core@2.5.65
  - @dyrected/sdk@2.5.65

## 2.5.64

### Patch Changes

- @dyrected/core@2.5.64
- @dyrected/sdk@2.5.64

## 2.5.63

### Patch Changes

- 42f92d0: Fix workflow and draft handling across the admin UI and core collection APIs.

  - stop showing the admin publishing status column for collections that only define a user `status` field
  - show workflow state labels and colors consistently in admin list and edit views
  - return published workflow documents correctly in public reads, including legacy entries without a materialized published snapshot
  - materialize workflow metadata on update responses so the admin can keep draft and transition state in sync
  - improve the example auth roles setup and docs so custom auth `roles` fields use the expected array-backed shape

- Updated dependencies [42f92d0]
  - @dyrected/core@2.5.63
  - @dyrected/sdk@2.5.63

## 2.5.62

### Patch Changes

- a1b867e: Use server-backed logout and clear revoked stored admin sessions

  The admin provider still treated logout as a purely client-side action after Dyrected auth moved to revocable server-backed sessions. Logging out from the admin cleared local storage, but it did not call the server logout route, so the current session stayed valid until expiry. The provider also kept dead tokens in local storage when bootstrapping `me()` failed, which caused repeated failed auth requests on reload after a session had already been revoked.

  The admin provider now calls the collection logout route before clearing local state, so admin logout actually revokes the current session. It also clears persisted auth state only on real stale-auth failures during bootstrap (`401` / `404`), so revoked or invalid stored sessions are cleaned up automatically without treating unrelated network errors as a logout.

- ee0e566: Fix token-mode live preview never showing the draft

  In `previewMode: "token"`, the preview pane minted a valid token but discarded it before it reached the iframe, so the frame kept loading published content and never reflected edits. The mint effect depended on the `data` object, so it re-ran on every parent render; its cleanup cancelled the in-flight mint, and the `if (cancelled) return` guard then skipped applying the token. The constant re-runs also cleared the debounce timer, so minting eventually stopped firing on edits.

  The effect now depends on a stable serialized key of the draft instead of the object, so it only re-runs on a real edit — cancellation now means "the draft changed again," and a successful mint is applied to the iframe as intended.

- Updated dependencies [a1b867e]
- Updated dependencies [16592a3]
- Updated dependencies [ee0e566]
- Updated dependencies [ee0e566]
- Updated dependencies [b3cccd2]
- Updated dependencies [4e5cfad]
  - @dyrected/core@2.5.62
  - @dyrected/knowledge@0.2.14
  - @dyrected/sdk@2.5.62

## 2.5.61

### Patch Changes

- b4a06ff: Admin: brand accent color, wired page metadata, and list export

  - Add `admin.branding.accentColor` — a second brand color for links, navigation accents, and focus rings (mapped to the `--intelligence` token) alongside `primaryColor`. Branding colors now also apply correctly in dark mode.
  - Wire `admin.meta.titleSuffix` into the browser tab title (it now reflects the current page and updates on navigation) and `admin.branding.favicon` into the page favicon. Both restore the host page's title/icon when the embedded admin unmounts.
  - Add an **Export Selected** bulk action on collection lists (export just the selected rows to CSV), and quote/escape CSV export values per RFC 4180 so values containing commas, quotes, or newlines no longer break columns.

  **Breaking (shipped as patch):** removed the no-op `basename` prop from `AdminUIProps` and the `@dyrected/vue` / `@dyrected/nuxt` wrappers, and stopped the CLI from scaffolding it. The admin routes internally with a hash router, so the panel's location is determined by the route of the page you render it in. If your app passes `basename`, remove it — it had no effect.

- b9b900b: Fix audit log and drafts/workflow panels not appearing in the Admin

  Three related fixes so `audit: true` and `drafts: true` surface their Admin UI as intended:

  - **Audit log button never showed.** The `/api/schemas` response hand-serialized each collection and omitted the `audit` and `drafts` flags, so the Admin's `schema.audit` was always `undefined` and the audit-history button never rendered regardless of config. Both flags are now included in the serialized schema.
  - **Workflow/version panel hidden for existing documents.** Setting `drafts: true` synthesizes a publishing workflow via `normalizeConfig`, but the panel only appears when a document carries `__workflow` metadata — which documents created before the workflow existed (e.g. seeded content) don't have. `materializeWorkflowDocument` now treats such legacy documents as already-published live content: it surfaces them with the workflow's published state (keeping them visible to the public) so the workflow panel appears. New documents are unaffected.
  - **Live/Draft badge missing on workflow collections.** The header publishing badge only rendered for collections without a workflow, and read the raw `status` field. It now derives from the workflow state when a workflow is present (a state flagged `published` shows "Live", otherwise "Draft"), so collections using `drafts: true` — including ones with no `status` field — show the correct badge.

- b9b900b: Server-side (token) live preview now works end to end

  `previewMode: "token"` was previously a config value with backend endpoints but no admin integration. It's now wired up for server-rendered and statically generated frontends that can't receive `postMessage`.

  - `@dyrected/admin`: in `token` mode the live-preview pane mints a short-lived token from the current draft (debounced) and loads the frontend iframe at `previewUrl?dyPreview=<token>`, reloading on change. Click-to-edit and live-as-you-type remain `postMessage`-only.
  - `@dyrected/sdk`: new `createPreviewToken({ collectionSlug, documentId?, data })` to mint a token, plus `getPreviewToken(search)` and `PREVIEW_TOKEN_PARAM` helpers for reading the `dyPreview` token from a request's query string. `@dyrected/react` and `@dyrected/vue` re-export the helpers; `@dyrected/nuxt` auto-imports `getPreviewToken`.
  - `@dyrected/core`: the server now logs a startup warning when `DYRECTED_JWT_SECRET` is unset, since token-mode preview signs with it.

  Token mode is refresh-based (a mint + iframe reload per change) and embeds the draft in the signed token — see the Live Preview → Server-side docs for the security notes (set `DYRECTED_JWT_SECRET`) and the large-document URL-length caveat.

- 49ed92c: Vue bridge shares the host app context, CLI sync respects DYRECTED_URL

  - `@dyrected/vue`: custom Vue components in the admin (custom field inputs and dashboard/list slots) now share the host app's context instead of each mounting an isolated Vue app. They can use the host app's plugins, `provide`/`inject`, Pinia, and i18n, and many custom components no longer spin up one full Vue app per instance.
  - `dyrected` (CLI): `sync:schema` now honors `DYRECTED_URL` (and the `NEXT_PUBLIC_` / `NUXT_PUBLIC_` / `VITE_` variants) from your environment. Previously the `--url` option's hardcoded default masked the env fallback, so it always synced to Dyrected Cloud regardless of your configured URL.
  - `@dyrected/admin`: fix the admin browser-title helper resolving a collection's label — it read a non-existent `collection.label` (collections use `labels.singular` / `labels.plural`), which broke the package build. Also corrected the misleading `AdminComponents` JSDoc (`fields` is keyed by the field's `admin.component` string, not field type; `collectionList` injects list slots rather than replacing the list view).

- Updated dependencies [b4a06ff]
- Updated dependencies [b9b900b]
- Updated dependencies [b9b900b]
  - @dyrected/core@2.5.61
  - @dyrected/knowledge@0.2.13
  - @dyrected/sdk@2.5.61

## 2.5.60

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

- 969f980: Fix DatePicker click bug, revert react-day-picker to v8, and fix focus warnings.

  - **Fixed DatePicker closing prematurely.** Intercept `pointerdown` events instead of `mousedown` on the wrapper, preventing the picker from instantly closing on click due to React event phase mismatches.
  - **Downgraded `react-day-picker` to v8.** Version 9 introduced breaking DOM/CSS structure that conflicted with our existing styling. Downgrading to the highly stable v8 restores standard navigation button interactions and styling.
  - **Fixed `aria-hidden` focus retention warning.** Replaced `aria-hidden` with the modern `inert` attribute on the closed calendar wrapper, forcing the browser to safely drop keyboard focus and satisfy screen reader constraints when the picker closes.

- Updated dependencies [1c13fc0]
  - @dyrected/core@2.5.60
  - @dyrected/knowledge@0.2.12
  - @dyrected/sdk@2.5.60

## 2.5.59

### Patch Changes

- Updated dependencies [8fe08dc]
  - @dyrected/core@2.5.59
  - @dyrected/sdk@2.5.59

## 2.5.58

### Patch Changes

- Add a production-ready access control model that supports booleans, Jexl strings, direct self-hosted functions, and named policies across collections, globals, and field access.

  Introduce top-level `accessPolicies` resolution in core, enforce collection/global/field access on the server, and preserve object-based Jexl filter results for row-level access constraints.

  Make Cloud schema sync safe by stripping function-based access rules from synced payloads, preserving only booleans, Jexl strings, and named policies, with clear warnings for unsupported rules.

  Harden the admin hooks sandbox message listener so it only accepts messages from the expected iframe source.

- Updated dependencies
  - @dyrected/core@2.5.58
  - @dyrected/sdk@2.5.58

## 2.5.57

### Patch Changes

- 44663d4: Centralize preview URL resolution into a shared admin utility and standardize project initialization with updated defaults and enhanced schema configuration.
- 8e03174: Add type-safe field builder helpers and related updates.

  - Add `defineField`, `defineBlock`, and a dedicated `define<Type>Field` helper for every field type (`defineTextField`, `defineRichTextField`, `defineRelationshipField`, …) to `@dyrected/core`. Each is an identity helper that injects the field `type` and preserves full document-shape inference through `defineCollection`/`defineGlobal`.
  - Add configurable `features` and `headingLevels` to rich-text fields. The Admin rich-text editor now enables only the configured toolbar controls and editor capabilities (disabling a feature also removes its keyboard shortcut and paste handling).
  - Migrate documentation examples, the `dyrected init` scaffold, and the `@dyrected/knowledge` recipes and prompt templates to use the new `define*Field` helpers.
  - Rename the `JWT_SECRET` environment variable to `DYRECTED_JWT_SECRET` — update your `.env` accordingly.
  - Filter unpublished documents out of public read responses.

- Updated dependencies [8e03174]
  - @dyrected/core@2.5.57
  - @dyrected/knowledge@0.2.11
  - @dyrected/sdk@2.5.57

## 2.5.56

### Patch Changes

- 9cb41d8: Render single-field arrays as a flat, reorderable list instead of accordion cards, with the label shown once and per-row actions (duplicate, move, delete) in an overflow menu. Add a `hideLabel` admin option to suppress a field's label where it would be redundant. Hide the admin's own mobile header when embedded so the host dashboard renders a single top bar, driven via a `dyrected:toggle-menu` window event. Fix the mobile nav drawer closing immediately after opening (the close-on-navigation effect depended on the open state and re-triggered itself); it now closes only when the route changes. Refresh the dashboard update-check cache on a TTL so the banner reflects newly published versions instead of freezing on the first value seen.
- Updated dependencies [9cb41d8]
  - @dyrected/core@2.5.56
  - @dyrected/sdk@2.5.56

## 2.5.55

### Patch Changes

- 734bd81: Improve table cell rendering with default string truncation, protect primary title columns from shrinking, enlarge row actions layout, and resolve local origin preview overrides for development.
  - @dyrected/core@2.5.55
  - @dyrected/sdk@2.5.55

## 2.5.54

### Patch Changes

- feat: visual and functional enhancements to the Admin UI

  - **Filenames**: Added a `getDisplayFilename` utility that strips directory path prefixes (e.g. `dyrected_cloud/...`) to show clean filenames in list views, media cards, and detail dialog inputs.
  - **Collection Icons**: Resolved custom collection icons (`schema.admin?.icon`) on list page headers, falling back dynamically to `Users` or `Database`.
  - **Data Table Layout**: Upgraded the `DataTable` visual presentation (borders, rounded corners, row heights, and backgrounds) to align with the media library's clean design aesthetics.
  - **Field Labels**: Updated `DataTable` search placeholders and View Settings column checklists to render human-readable field labels instead of raw database keys.
  - **Build Cleanups**: Suppressed Rollup `MODULE_LEVEL_DIRECTIVE` and sourcemap warnings for clean Vite/Nuxt client builds.
  - @dyrected/core@2.5.54
  - @dyrected/sdk@2.5.54

## 2.5.53

### Patch Changes

- Updated dependencies [8e391a5]
- Updated dependencies [8e391a5]
  - @dyrected/core@2.5.53
  - @dyrected/knowledge@0.2.10
  - @dyrected/sdk@2.5.53

## 2.5.52

### Patch Changes

- ea1d99d: Block icons & variants, a cleaner admin loading state, dark-mode text fix, and OpenAPI/Swagger fixes.

  **Block schema (`@dyrected/core`)**

  - `Block` now supports `icon` (a Lucide `AdminIconName`) and `description` (a one-line summary), shown on block cards and in the block library.
  - New `Block.variants` (`BlockVariant[]`) — presentation variants over a shared field set. The chosen variant is stored on each block row under the reserved `variant` key and passed to the render component as a `variant` prop. Switching variant preserves the author's content.

  **Admin (`@dyrected/admin`)**

  - Redesigned block cards to match the visual editor: drag handle, icon tile, title, and a description/variant subtitle, with an accent selected state; duplicate/delete reveal on hover.
  - Added an in-block **variant switcher** (drill-in and inline modes) that writes the `variant` key and updates the live preview immediately; new blocks default to the first variant, and older rows backfill a variant on load.
  - Click-to-edit / error-summary navigation now switches to the tab that owns the target block, so drilling into a field on a non-active tab actually mounts its sub-form (previously showed only the breadcrumb).
  - **Dark-mode fix:** the admin root now applies a base `color`/`background` from the theme tokens, so raw inputs, ghost/outline buttons, and plain text are legible in dark mode instead of falling back to black.
  - **Cleaner bootstrap:** a single branded `AdminSplash` replaces the mismatched "Loading Dashboard…" / "Authenticating…" screens across initial mount and auth resolution (embedded and standalone), so cold load reads as one continuous step.
  - The setup screen now links to the backend's interactive **API reference (Swagger)** at `/api/docs`.
  - **URL-driven nested navigation:** the active form tab (`?tab=`) and the block drill-in trail (`?block=`) now live in the URL. Drilling into a block pushes a history entry, so the browser/mobile back button steps back out of a block to its list; tab switches replace (no history spam); deep links and refreshes restore the drilled-in view. (Embedded `HashRouter` mode; the standalone iframe's `MemoryRouter` keeps the in-app breadcrumb.)
  - **Redesigned tabs:** compact underline tabs pinned at the top, horizontally scrollable on mobile, replacing the pill tab bar and the mobile accordion — one consistent pattern across breakpoints.
  - Mobile: the edit page can toggle between the form and the live preview (single-pane) via an action-rail switch.

  **Render packages (`@dyrected/react`, `@dyrected/vue`)**

  - `BlocksItem` now types the optional `variant` field; it already flows to block components via prop spreading.

  **Backend (`@dyrected/core`)**

  - Swagger UI now resolves its OpenAPI spec **relative to the docs page**, so `/api/docs` works when the app is mounted under a prefix (e.g. a Nuxt `apiBase: "/dyrected"`) instead of 404-ing on an absolute `/api/openapi.json`.

- 227449f: Nested block editor, live-preview click-to-edit, and a redesigned edit page.

  **Admin**

  - Redesigned the collection edit page: live preview on the left, form on the right, with a vertical action rail (Save, New, Preview, Workflow, View, Reset, Info) replacing the horizontal header icon cluster.
  - Nested block/array/object editing via drill-in navigation with breadcrumbs, backed by a new `NestedEditorContext` with stable-id path tracking (survives reorder/delete) and a shared `resolveContainerPath` utility.
  - Live-preview click-to-edit: clicking an annotated element in the preview iframe drills into the owning block and focuses the exact field. The global error summary now also drills in before scrolling.
  - Drill-in (nested form) is only used when live-preview mode is on; otherwise blocks render inline as a flat form. `array`/`object` drill-in is opt-in via `admin.drillIn`.
  - The nav sidebar auto-collapses while live preview is open and restores afterwards.
  - Document metadata moved into an Info popover on the rail; the workflow panel is an independent rail toggle; fields without an `admin.tab` are grouped into a tab named after the collection's singular label; the block library modal is now reliably scrollable.
  - Added a scalar `usePreference` hook.

  **Site packages (`@dyrected/vue`, `@dyrected/react`, `@dyrected/nuxt`, `@dyrected/next`)**

  - New `Blocks` component plus `useDyPath` / `provideDyPath` (`DyPathProvider` in React, `DyPathScope` in Vue) for low-effort `data-dy-path` annotation — authors pass only a field name and the ancestor supplies the base path.
  - `useLivePreview` now supports edit mode: on `dyrected-enter-edit-mode` it highlights and captures clicks on `[data-dy-path]` elements (via document-level event delegation) and reports them to the admin.
  - Nuxt module auto-imports `useDyPath`/`provideDyPath` and registers the `DyrectedBlocks` component.
  - `@dyrected/next` re-exports `Blocks`, `DyPathProvider`, and `useDyPath` so Next.js apps import everything from one package.

- ea1d99d: Upload MIME/size validation and add-media-from-URL.

  **Core (`@dyrected/core`)**

  - New `upload-validation` utility: `isMimeAllowed` (supports `*`, `type/*`, and exact `type/subtype` patterns, case-insensitive) and payload validation that returns a typed error with the correct HTTP status (`415 Unsupported Media Type` or `413 Payload Too Large`).
  - The media controller enforces a collection's `upload` config (`allowedMimeTypes`, `maxFileSize`) on upload and accepts external media references.

  **Admin (`@dyrected/admin`)**

  - Add media from a URL: `external-media` builder + `useAddMediaFromUrl` hook detect YouTube/Vimeo videos, direct image URLs, and generic files, and store them as reference-only media records (no file bytes). The media grid and preview components key off the resulting `mimeType` (`video/youtube`, `video/vimeo`, `image/external`, …) to render each asset correctly.
  - Media picker, media card, media library dialog, and media page updated to support external media and surface upload validation errors.

  **SDK (`@dyrected/sdk`)**

  - Support for external media references and upload validation feedback.

- Updated dependencies [ea1d99d]
- Updated dependencies [ea1d99d]
- Updated dependencies [ea1d99d]
  - @dyrected/core@2.5.52
  - @dyrected/knowledge@0.2.9
  - @dyrected/sdk@2.5.52

## 2.5.51

### Patch Changes

- @dyrected/core@2.5.51
- @dyrected/sdk@2.5.51

## 2.5.50

### Patch Changes

- 08b7839: Resolve preview domain dynamically using schemas siteUrl, prefix/strip url field domains using siteUrl origin, and update block builder library dialog with scrollable 3-column desktop layout.
- Updated dependencies [08b7839]
  - @dyrected/core@2.5.50
  - @dyrected/sdk@2.5.50

## 2.5.49

### Patch Changes

- b23b116: Add upgrade command, non-interactive init options, and unified combobox URL field redesign.
- Updated dependencies [03acdb6]
  - @dyrected/knowledge@0.2.7
  - @dyrected/core@2.5.49
  - @dyrected/sdk@2.5.49

## 2.5.48

### Patch Changes

- 38bfacb: Fix CSV importer: drag & drop, file validation, empty file rejection, invalid row handling, network failure retry, and full-page layout

  - Drag and drop now works on the upload zone (was advertised but never wired up) (CI-005)
  - Non-CSV files dropped or selected show a clear "Unsupported file type" error and stay on the upload screen (CI-005)
  - Empty CSV files (zero data rows) are rejected with an explicit message instead of advancing to a blank mapping step (CI-006)
  - At the preview step, if all rows are invalid the Start Import button is disabled and a blocking error is shown; if some rows are invalid an acknowledgement checkbox must be checked before import can proceed, preventing silent partial data creation (CI-029)
  - Rows that fail due to network or API errors during import are tracked separately from validation failures; a "Retry N Failed Rows" button appears on the complete screen so users can retry without re-uploading or re-mapping (CI-030)
  - CSV import now renders as a full-page layout instead of a constrained modal, giving the validation table sufficient room to display all columns and rows

- 7cdfb01: Improve cloud admin auth collection resolution and delegated membership handling

  - Prefer the `__admins` collection for admin auth when present, then fall back to the configured `adminAuth.collectionSlug`, then the first auth collection
  - Return the resolved admin auth collection slug in public admin auth config so the admin UI and server agree on the active auth collection
  - Pass a normalized hook request context to delegated provider membership handlers so cloud-backed user management hooks can safely read query params and request headers
  - Preserve multipart upload behavior in the SDK by letting fetch set the multipart boundary automatically

- Updated dependencies [676ba83]
- Updated dependencies [7cdfb01]
  - @dyrected/knowledge@0.2.5
  - @dyrected/core@2.5.48
  - @dyrected/sdk@2.5.48

## 2.5.47

### Patch Changes

- Normalize cloud-issued admin session token roles for client-side access checks.
  - @dyrected/core@2.5.47
  - @dyrected/sdk@2.5.47

## 2.5.46

### Patch Changes

- 11c8ba0: Add low-impact dark mode support to the admin UI with system, light, and dark theme preferences.
  - @dyrected/core@2.5.46
  - @dyrected/sdk@2.5.46

## 2.5.45

### Patch Changes

- Updated dependencies [e94ec78]
  - @dyrected/core@2.5.45
  - @dyrected/sdk@2.5.45

## 2.5.44

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.5.44
  - @dyrected/sdk@2.5.44

## 2.5.43

### Patch Changes

- feat: add support for external authentication provider exchange and update Node.js requirement to 22+
- Updated dependencies
  - @dyrected/core@2.5.43
  - @dyrected/sdk@2.5.43

## 2.5.42

### Patch Changes

- Updated dependencies [afa1ae0]
  - @dyrected/core@2.5.42
  - @dyrected/sdk@2.5.42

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

- Updated dependencies [8f9d96d]
  - @dyrected/core@2.5.41
  - @dyrected/sdk@2.5.41

## 2.5.40

### Patch Changes

- Updated dependencies [d5aa016]
  - @dyrected/core@2.5.40
  - @dyrected/sdk@2.5.40

## 2.5.39

### Patch Changes

- b5c8fea: fix: improve CSV importer data handling and simplify UI components by removing unused pagination and refactoring select options.
  - @dyrected/core@2.5.39
  - @dyrected/sdk@2.5.39

## 2.5.38

### Patch Changes

- 60e0617: feat: implement CSV import component with column mapping, validation, and batch processing support
  - @dyrected/core@2.5.38
  - @dyrected/sdk@2.5.38

## 2.5.37

### Patch Changes

- 0b13e96: feat: add customizable field widths to collection edit layouts and unify list page view settings

  - Added customizable field widths (25%, 33%, 50%, 66%, 75%, 100%) to edit forms, enabling side-by-side field positioning.
  - Expanded the layout preferences API and SDK client to handle generic LayoutItem objects (`Array<{ name: string; width?: string }>`).
  - Consolidated the list view mode selector and column configure popovers into a unified "View Settings" panel.
  - Enabled column visibility toggles (checklists) directly inside the new unified view settings popover, syncing visible columns with the data table.

- Updated dependencies [0b13e96]
  - @dyrected/core@2.5.37
  - @dyrected/sdk@2.5.37

## 2.5.36

### Patch Changes

- eb77809: Native Spreadsheet Editing (Airtable-style)
  User can bulk edit with spreadsheet
  - @dyrected/core@2.5.36
  - @dyrected/sdk@2.5.36

## 2.5.35

### Patch Changes

- docs: add JSDoc comments to public API, form utilities, and core helper functions
  - @dyrected/core@2.5.35
  - @dyrected/sdk@2.5.35

## 2.5.34

### Patch Changes

- 46b11d6: fix: add optional chaining to resolvedSchemas to prevent runtime error when accessing admin components
  - @dyrected/core@2.5.34
  - @dyrected/sdk@2.5.34

## 2.5.33

### Patch Changes

- @dyrected/core@2.5.33
- @dyrected/sdk@2.5.33

## 2.5.32

### Patch Changes

- Updated dependencies [9fcf1e2]
  - @dyrected/core@2.5.32
  - @dyrected/sdk@2.5.32

## 2.5.31

### Patch Changes

- fa1ad68: feat: add workflow reference generation scripts, improve admin documentation, and implement dashboard testing utilities
- Updated dependencies [fa1ad68]
  - @dyrected/core@2.5.31
  - @dyrected/sdk@2.5.31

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

- Updated dependencies [1a2e552]
  - @dyrected/core@2.5.30
  - @dyrected/sdk@2.5.30

## 2.5.29

### Patch Changes

- Render type-safe collection and global Lucide icons in the sidebar with contextual fallbacks.
- cbc6dad: Lower Admin UI scoped reset specificity with `:where(...)` so component utility classes can override reset styles normally.
  - @dyrected/core@2.5.29
  - @dyrected/sdk@2.5.29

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

- Updated dependencies [fd36dfd]
  - @dyrected/core@2.5.28
  - @dyrected/sdk@2.5.28

## 2.5.27

### Patch Changes

- 8c27ba9: refactor: unify React dependency resolution across packages and optimize Vite/Next configuration for dependency sharing
  - @dyrected/core@2.5.27
  - @dyrected/sdk@2.5.27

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

- Updated dependencies [7db84cc]
  - @dyrected/core@2.5.26
  - @dyrected/sdk@2.5.26

## 2.5.25

### Patch Changes

- ed94c3a: feat: implement join field backend population and fix frontend display

  Backend:

  - Populate join fields in API responses (find/findOne) with related docs
  - Add configurable `limit` property to join field type (default 10)
  - Include `collection`, `on`, and `limit` in schema endpoint serialization
  - Skip join population at depth > 0 to prevent infinite recursion

  Frontend:

  - Read backend-populated join data via useWatch instead of separate API calls
  - Fix "Create new" button route from /create to /new
  - Pre-fill relationship fields from URL query params on new entry creation
  - Include join field data in form default values for display

  Other:

  - Add CSV export to collection list page
  - Add functional access control tests
  - Update collection/global controller hooks

- Updated dependencies [ed94c3a]
  - @dyrected/core@2.5.25
  - @dyrected/sdk@2.5.25

## 2.5.24

### Patch Changes

- 71348fb: feat: implement client-side image compression and update admin-shell mobile layout with branding and user identity
  - @dyrected/core@2.5.24
  - @dyrected/sdk@2.5.24

## 2.5.23

### Patch Changes

- feat: add custom field component support, field-level error boundaries, and fix React instance mismatch in Vue bridge
- Updated dependencies
  - @dyrected/core@2.5.23
  - @dyrected/sdk@2.5.23

## 2.5.22

### Patch Changes

- Fix tabs roving focus error, resolve Nuxt module production build config loading, and add user profile display in admin sidebar footer.
  - @dyrected/core@2.5.22
  - @dyrected/sdk@2.5.22

## 2.5.21

### Patch Changes

- refactor: update form-engine to use TabsList and implement dynamic hot-reloading for database configuration in Nuxt module
  - @dyrected/core@2.5.21
  - @dyrected/sdk@2.5.21

## 2.5.20

### Patch Changes

- 298a35b: feat: enable inline document creation within RelationshipPicker and add support for custom search values in SelectField
  - @dyrected/core@2.5.20
  - @dyrected/sdk@2.5.20

## 2.5.19

### Patch Changes

- @dyrected/core@2.5.19
- @dyrected/sdk@2.5.19

## 2.5.18

### Patch Changes

- 09d6e92: Minor improvements

  - move Admin UI to @dyrected/react, add DyrectedMedia components, and introduce withDyrected Next.js config for dependency resolution.
  - consolidate React components in @dyrected/react, re-export from @dyrected/next, and add Next.js config wrapper
  - remove restrictive vertical scroll constraints across block builder, edit page, and media components
  - add password reset flow with token handling and UI views
  - add time picker field and image cropping functionality to media picker
  - enable image cropping, add clipboard file paste to media manager, and add support for date range pickers.

- Updated dependencies [09d6e92]
  - @dyrected/core@2.5.18
  - @dyrected/sdk@2.5.18

## 2.5.17

### Patch Changes

- bd0d9a3: feat: document hook isolation behaviors, add clear button to multi-select, and optimize JEXL condition/access evaluation with memoized compilation.
- Updated dependencies [bd0d9a3]
  - @dyrected/core@2.5.17
  - @dyrected/sdk@2.5.17

## 2.5.16

### Patch Changes

- 414b005: - feat: add generic typing to defineCollection and defineGlobal, introduce HookRequestContext, and enhance DynamicOptions interfaces.

  - feat: implement automatic document shape inference for collection and global definitions via field array analysis
  - feat: enhance rich text editor link management, add time support to date picker, and update radio field props
  - feat: add table support to rich text editor, introduce datetime field type, and improve form engine type safety.

- Updated dependencies [414b005]
  - @dyrected/core@2.5.16
  - @dyrected/sdk@2.5.16

## 2.5.15

### Patch Changes

- 356a7a5: feat: implement recursive lifecycle hooks system with collection/field level execution and admin sandbox support
  refactor: implement flexible grid-based form layout with radio field support and make selecet and multiselect filed searchable
- Updated dependencies [356a7a5]
  - @dyrected/core@2.5.15
  - @dyrected/sdk@2.5.15

## 2.5.14

### Patch Changes

- 959b5c5: Fix branding logo rendering by replacing the buggy comma operator with `getMediaUrl`. Resolve Nuxt module template and config-load path issues, and bundle the `qs` dependency inside the SDK to eliminate browser compatibility errors.
- Updated dependencies [959b5c5]
  - @dyrected/sdk@2.5.14
  - @dyrected/core@2.5.14

## 2.5.13

### Patch Changes

- 2961a9d: - Implement secure password field support (hashing, validation, and UI input form handling) and a password update endpoint.
  - Implement configuration cache invalidation for hot-reloading.
  - Add collection schema support for labels, simplify server handler config resolution, and add a Nuxt dynamic pages setup guide.
- Updated dependencies [2961a9d]
  - @dyrected/core@2.5.13
  - @dyrected/sdk@2.5.13

## 2.5.12

### Patch Changes

- admin
  • Introduced character‑count UI for fields with maxLength.
  • Refactored field components to improve placeholder handling and default values.

  nuxt
  • Fixed SSR data‑fetching and dynamic‑route rendering bugs.
  • Added hot‑reloading support for configuration files.

- Updated dependencies
  - @dyrected/core@2.5.12
  - @dyrected/sdk@2.5.12

## 2.5.11

### Patch Changes

- ff1a756: fix: implement interactive form validation summary and enhance field handling logic for relationships and arrays
  - @dyrected/core@2.5.11
  - @dyrected/sdk@2.5.11

## 2.5.10

### Patch Changes

- 4a6881b: **`@dyrected/admin` — Patch**

  - **Media library**: Replaced the narrow Sheet sidebar with a spacious Dialog (60/40 split-view) for a WordPress-style media editing experience.
  - **Infinite scroll**: Replaced pagination with infinite scroll on the media library page.
  - **Media preview**: Added a dynamic media preview block (image/audio/video/file) at the top of the `EditEntryPage` for upload collections.
  - **Alt & Caption fields**: Default `alt` and `caption` fields are now automatically injected in the "Edit Full Details" form for media collections, even when the user hasn't defined them explicitly — with duplicate prevention.
  - **Sticky save bar**: Added a frosted-glass sticky "Save Changes" bar at the bottom of both the collection edit page and global editor page, so users don't need to scroll back to the top to save.
  - **Read-only filename**: Filename field in the media dialog is now read-only to prevent storage key corruption.
  - **"Edit Full Details" button**: Added navigation from the media dialog to the full schema-driven entry editor for managing complex custom fields.
  - **Array delete button**: Made the delete button on sortable array items visibly red by default instead of nearly invisible.
  - **Block builder preview**: Truncated the collapsed block preview text to 50 characters so block cards don't grow with long content.
  - **URL validation**: Updated the `url` field Zod schema to support both simple strings and structured URL objects (external/internal link data) to resolve validation errors when saving URLs.

  **`@dyrected/core` — Patch**

  - **Default Query Depth**: Increased default API population depth for `findOne` and `global` endpoints to `10` to guarantee deep/full resolution of relationships and media by default.
  - **URL Field Population**: Enhanced the `PopulationService` to dynamically resolve internal `url` fields. It now populates the target document, recursively applies defaults, and rewrites the relative URL to use the target's slug (or falls back to ID).
  - **Nested Document Defaults**: The `PopulationService` now automatically applies default values to related documents during relationship population.
  - **Recursion Depth Bug Fix**: Fixed an issue in `findOne` and `global` controllers where population starting depth was initialized incorrectly, which blocked relationship populating when depth limit was low.

- Updated dependencies [4a6881b]
  - @dyrected/core@2.5.10
  - @dyrected/sdk@2.5.10

## 2.5.9

### Patch Changes

- a8fa0b7: refactor: normalize logical operators to uppercase in parser and media-picker query
- Updated dependencies [a8fa0b7]
  - @dyrected/core@2.5.9
  - @dyrected/sdk@2.5.9

## 2.5.8

### Patch Changes

- refactor: type MediaPicker preview function with Media interface
- Updated dependencies
  - @dyrected/core@2.5.8
  - @dyrected/sdk@2.5.8

## 2.5.7

### Patch Changes

- 890c56a: - **URL Field Evolution**: Implemented a modern dual-mode URL Field component featuring a direct toggle between external links and a dynamic internal page/document selector (complete with direct database slug binding and custom label fields).
  - **Global Settings Configuration**: Added native Global Configuration support, with robust schema validation, configuration normalization, hydration mechanisms, and full type safety across standard field components.
  - **Form Engine & Block Builder Revamp**:
    - Re-architected the Block Builder with interactive, collapsible block layout items, custom drag-and-drop sort handlers, and automatic field-value summary crawling for collapsed block previews.
    - Replaced the simple dropdown block selector with a visual center-aligned **Block Library Dialog Modal** featuring soft-indicator layer graphics.
    - Standardized external save triggers (header Save button & `⌘S` shortcut) using native HTML5 `form` attributes to bind seamlessly with the Hook Form submit engine.
    - Enlarged block titles and integrated center-aligned dashed "Add Block" buttons directly under the block lists for optimized edit flow.
- Updated dependencies [890c56a]
  - @dyrected/core@2.5.7
  - @dyrected/sdk@2.5.7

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

- Updated dependencies [2f2999e]
  - @dyrected/core@2.5.6
  - @dyrected/sdk@2.5.6

## 2.5.5

### Patch Changes

- Normalize version to 2.5.5 to align all `@dyrected/*` packages in a fixed release group. All packages now move together on every future release.
- Updated dependencies
  - @dyrected/core@2.5.5
  - @dyrected/sdk@2.5.5

## 2.5.3

### Patch Changes

- Updated the CLI DX
- Updated dependencies
  - @dyrected/core@2.5.2
  - @dyrected/sdk@2.4.6

## 2.5.2

### Patch Changes

- improve Nuxt server request URL handling
- Updated dependencies
  - @dyrected/core@2.5.1
  - @dyrected/sdk@2.4.5

## 2.5.1

### Patch Changes

- cdc953e: Fixed mising CSS and added dy- prefix to all classes in components

## 2.5.0

### Minor Changes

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

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.5.0
  - @dyrected/sdk@2.4.2

## 2.4.2

### Patch Changes

- 5dd7403: fix: resolve SSR data fetching and dynamic route rendering in Nuxt and SDK
- Updated dependencies [5dd7403]
  - @dyrected/core@2.4.1
  - @dyrected/sdk@2.4.1

## 2.4.1

### Patch Changes

- fix: include dist directory in npm package

## 2.4.0

### Minor Changes

- Infrastructure standardization, MySQL adapter improvements, and SDK robustness testing.

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.4.0
  - @dyrected/sdk@2.4.0

## 2.3.0

### Minor Changes

- Standardize database infrastructure and implement field promotion.
  - **Field Promotion**: Added 'promoted' option to Collection fields to extract JSON data into native SQL columns for indexing and performance.
  - **Lazy Migrations**: Added 'renameTo' support for seamless field renames without breaking existing data.
  - **Auto-Seeding**: Standardized 'initialData' seeding logic across all adapters.
  - **MySQL Adapter**: New robust MySQL adapter implementation.
  - **Strict Filtering**: Improved query translation parity across all SQL-based adapters.

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.3.0
  - @dyrected/sdk@2.3.0

## 2.0.1

### Patch Changes

- 220818c: ### @dyrected/core

  - **New Discovery Workflow**: Refined the AI setup prompt with a multi-step "Phase 0" discovery process to improve initial project scoping.
  - **Nomenclature Standardization**: Updated all system prompts to use "Nuxt.js" nomenclature and improved schema definition examples.

  ### @dyrected/db-postgres & @dyrected/db-sqlite
  - **Architecture Documentation**: Added source-level documentation explaining the use of raw SQL drivers (postgres.js/better-sqlite3) alongside Drizzle to support dynamic runtime schemas.

  ### @dyrected/admin
  - **Internal Maintenance**: Synchronized internal documentation and field renderer context to support the latest core setup workflows.

- Updated dependencies [220818c]
  - @dyrected/core@2.1.0

## 2.0.0

### Major Changes

- Updated all storage adapters to support `Uint8Array` buffers and file prefixing.
  - **Storage API Update**: The `buffer` parameter in `StorageAdapter.upload` and `resolve` now expects a `Uint8Array` instead of a Node.js `Buffer`. This ensures better compatibility across different JavaScript environments.
  - **File Prefixing**: Added support for an optional `prefix` parameter in `StorageAdapter.upload` to allow organizing files into subfolders or prefixes (supported by Cloudinary, S3, B2, and Local storage).
  - **Alignment**: Standardized `CloudinaryStorageAdapter`, `LocalStorageAdapter`, `S3StorageAdapter`, and `B2StorageAdapter` to strictly follow the `@dyrected/core` interface.

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.0.0
  - @dyrected/sdk@2.0.0

## 1.0.9

### Patch Changes

- d8e1f29: bump package versions and update export conditions for admin package
- Updated dependencies [d8e1f29]
  - @dyrected/core@1.0.9
  - @dyrected/sdk@1.0.9

## 1.0.6

### Patch Changes

- Add functional exports for all database and storage adapters (e.g., mongodbAdapter, sqliteAdapter, s3Storage) to provide a more ergonomic API and fix runtime re-attachment errors in Nuxt.
- Updated dependencies
  - @dyrected/core@1.0.7
  - @dyrected/sdk@1.0.5

## 1.0.5

### Patch Changes

- Standardize framework integrations for Next.js and Nuxt. Refactor AI setup prompt into a Senior Content Architect mission with explicit architecture and discovery requirements. Fix CLI Nuxt template for zero-import architecture.
- Updated dependencies
  - @dyrected/core@1.0.6
  - @dyrected/sdk@1.0.4

## 1.0.4

### Patch Changes

- Standardized environment variable handling across Next.js and Nuxt (prioritizing `NEXT_PUBLIC_` and `NUXT_PUBLIC_` prefixes).
  Improved CLI initialization flow by saving AI setup prompts to `dyrected-ai-prompt.md` and refining the framework-specific setup instructions.
  Fixed type emission and dependency exports for `@dyrected/admin` to ensure stable builds in consuming applications.
  Added a drop-in `DyrectedAdmin` component for Next.js.
  Updated documentation with clearer self-hosted and cloud integration steps.
- Updated dependencies
  - @dyrected/core@1.0.4

## 1.0.3

### Patch Changes

- Standardized environment variable handling across Next.js and Nuxt integrations.
  - CLI now generates .env templates with framework-specific prefixes (NEXT*PUBLIC* / NUXT*PUBLIC*).
  - Next.js and Nuxt clients automatically resolve these prefixed variables for client-side use.
  - Added a dedicated `@dyrected/next/admin` component for easy dashboard embedding in Next.js.
  - Fixed TypeScript type generation for the Admin UI package.
- Updated dependencies
  - @dyrected/core@1.0.3
  - @dyrected/sdk@1.0.3

## 1.0.1

### Patch Changes

- bfc3468: Initial public release of the Dyrected CMS ecosystem.
- Updated dependencies [bfc3468]
  - @dyrected/core@1.0.1
  - @dyrected/sdk@1.0.1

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

### Patch Changes

- Updated dependencies [00f9439]
  - @dyrected/core@1.0.0
  - @dyrected/sdk@1.0.0
