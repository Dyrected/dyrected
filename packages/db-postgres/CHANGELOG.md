# @dyrected/db-postgres

## 2.50.0

### Patch Changes

- @dyrected/core@2.50.0

## 2.49.0

### Patch Changes

- 75648ce: Dependency updates for `npm audit` warnings:

  - `nodemailer` 11, `mongodb` 7, and newer `mysql2` and `papaparse`.
  - `@dyrected/db-mongodb` now needs MongoDB server 4.4 or later, and Node.js 20.19 or later.
  - Removed `drizzle-orm`, which the SQLite and Postgres adapters listed but never used.
  - `@dyrected/plugin-notifications` accepts `nodemailer` up to 11.

- Updated dependencies [07a059c]
- Updated dependencies [2272607]
- Updated dependencies [75648ce]
- Updated dependencies [f15be45]
- Updated dependencies [8f8557f]
  - @dyrected/core@2.49.0

## 2.48.0

### Patch Changes

- Updated dependencies [2900266]
  - @dyrected/core@2.48.0

## 2.47.0

### Patch Changes

- Updated dependencies [ec2ffc0]
- Updated dependencies [294964c]
  - @dyrected/core@2.47.0

## 2.46.2

### Patch Changes

- @dyrected/core@2.46.2

## 2.46.1

### Patch Changes

- Updated dependencies [c95f488]
  - @dyrected/core@2.46.1

## 2.46.0

### Patch Changes

- Updated dependencies [f6d7e63]
  - @dyrected/core@2.46.0

## 2.45.2

### Patch Changes

- @dyrected/core@2.45.2

## 2.45.1

### Patch Changes

- Updated dependencies [4fcd720]
  - @dyrected/core@2.45.1

## 2.45.0

### Patch Changes

- @dyrected/core@2.45.0

## 2.44.0

### Patch Changes

- Updated dependencies [36f1383]
  - @dyrected/core@2.44.0

## 2.43.2

### Patch Changes

- @dyrected/core@2.43.2

## 2.43.1

### Patch Changes

- @dyrected/core@2.43.1

## 2.43.0

### Patch Changes

- Updated dependencies [ec3cb97]
  - @dyrected/core@2.43.0

## 2.42.0

### Patch Changes

- Updated dependencies [8e740fc]
- Updated dependencies [8e740fc]
  - @dyrected/core@2.42.0

## 2.41.0

### Patch Changes

- Updated dependencies [e960bc8]
  - @dyrected/core@2.41.0

## 2.40.1

### Patch Changes

- @dyrected/core@2.40.1

## 2.40.0

### Patch Changes

- Updated dependencies [54dbec1]
  - @dyrected/core@2.40.0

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

- Updated dependencies [a9dd831]
- Updated dependencies [167b33e]
  - @dyrected/core@2.39.0

## 2.38.0

### Patch Changes

- 704213f: Security fixes. Upgrade `@dyrected/core` and your database adapter together.

  - **SQL injection (SQLite, MySQL, Postgres):** a user allowed to update a record could put SQL into a field name and read any table in the database. Field names containing quotes, backslashes, `?`, `,`, `{`, `}` or control characters, or starting with `$`, are now refused. Postgres also treats `limit` and `page` as numbers only.
  - **Password hashes through aggregations:** anyone allowed to read an auth collection could ask for the distinct values of `password`. Aggregations now accept only fields the user can read and filter on.
  - **Field write access:** an update key such as `profile.role` could change a field whose `access.update` denied it. Updates through the API must now send the whole field, such as `{ "profile": { ... } }`.

  After upgrading, change your `DYRECTED_JWT_SECRET`, API keys and passwords if people you do not fully trust could read or update records.

- Updated dependencies [4604eeb]
- Updated dependencies [586ad4b]
- Updated dependencies [9515736]
- Updated dependencies [e59406a]
- Updated dependencies [791af26]
- Updated dependencies [704213f]
- Updated dependencies [4604eeb]
  - @dyrected/core@2.38.0

## 2.37.0

### Patch Changes

- 74a355d: AI is now limited to admin users: `/api/ai/*` answers `403` to users of any auth collection other than the admin collection.

  Fix AI chat history on SQL databases, where loading or creating a thread failed with "no such table". Threads and messages are now stored like other collections.

- 4435c83: Index AI history on SQL databases, and hide drafts for per-project schemas that only say `drafts: true`. On MySQL, creating a document in such a collection now creates its workflow tables first.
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

## 2.36.1

### Patch Changes

- Updated dependencies [1f32bdc]
  - @dyrected/core@2.36.1

## 2.36.0

### Patch Changes

- Updated dependencies [b552cfb]
  - @dyrected/core@2.36.0

## 2.35.3

### Patch Changes

- @dyrected/core@2.35.3

## 2.35.2

### Patch Changes

- @dyrected/core@2.35.2

## 2.35.1

### Patch Changes

- Updated dependencies [4789935]
  - @dyrected/core@2.35.1

## 2.35.0

### Patch Changes

- fc737b4: `create` no longer returns the internal `created_at` and `updated_at` columns alongside `createdAt` and `updatedAt`. This showed up in the document returned by a Trash restore.
- Updated dependencies [17f58ba]
- Updated dependencies [fc737b4]
  - @dyrected/core@2.35.0

## 2.34.2

### Patch Changes

- Updated dependencies [7ac003c]
- Updated dependencies [8d97403]
  - @dyrected/core@2.34.2

## 2.34.1

### Patch Changes

- @dyrected/core@2.34.1

## 2.34.0

### Patch Changes

- Updated dependencies [f6b208f]
  - @dyrected/core@2.34.0

## 2.33.1

### Patch Changes

- Updated dependencies [0cddbaa]
- Updated dependencies [da5bcf0]
  - @dyrected/core@2.33.1

## 2.33.0

### Patch Changes

- Updated dependencies [65919b0]
  - @dyrected/core@2.33.0

## 2.32.0

### Patch Changes

- Updated dependencies [c9e7029]
  - @dyrected/core@2.32.0

## 2.31.0

### Patch Changes

- Updated dependencies [77cc837]
  - @dyrected/core@2.31.0

## 2.30.0

### Patch Changes

- Updated dependencies [7460006]
- Updated dependencies [ca73422]
- Updated dependencies [d9987cd]
  - @dyrected/core@2.30.0

## 2.29.0

### Patch Changes

- b75c216: Sort number and money fields by value on PostgreSQL and MySQL. Fields that were not promoted to a column used to sort as text, so `-views` returned 50, 5, 20 instead of 50, 20, 5.
- fc599fa: Filter number and money fields by value on every database. On PostgreSQL and MySQL, fields that were not promoted to a column compared as text, so `views > 10` matched `5`. Numeric strings from a query string, such as `where[views][greater_than]=10`, now become numbers before the query runs, which fixes filters that matched nothing on SQLite and MongoDB. `coerceBooleanWhere` is now `coerceTypedWhere`; the old name still works.
- Updated dependencies [ff8e7e9]
- Updated dependencies [fc599fa]
- Updated dependencies [cbc85c2]
- Updated dependencies [400e444]
- Updated dependencies [7dfa3fd]
- Updated dependencies [10cd860]
  - @dyrected/core@2.29.0

## 2.28.0

### Patch Changes

- Updated dependencies [42b601a]
- Updated dependencies [2c4b7b9]
  - @dyrected/core@2.28.0

## 2.27.1

### Patch Changes

- @dyrected/core@2.27.1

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

### Patch Changes

- 6318919: Read promoted `number` fields back as numbers, and MySQL timestamps back as UTC.

  Postgres returned a promoted `number` column (NUMERIC) as a string, and MySQL returned its DECIMAL column as one (`"1797231717314.0000"`), so a field typed `number` came back as text. Both now return a number, like the JSON copy of the value and like SQLite and MongoDB.

  On MySQL, `find` and `findOne` returned `createdAt` and `updatedAt` as the raw `"2025-01-15 10:00:00.000"` string, which JavaScript reads as local time. On a server or app not running in UTC the value shifted by the UTC offset. They are now returned as UTC ISO strings, as `create` and `update` already did.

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

## 2.26.0

### Patch Changes

- Updated dependencies [4f0c3e6]
  - @dyrected/core@2.26.0

## 2.25.0

### Patch Changes

- Updated dependencies [d5ce626]
  - @dyrected/core@2.25.0

## 2.24.3

### Patch Changes

- @dyrected/core@2.24.3

## 2.24.2

### Patch Changes

- @dyrected/core@2.24.2

## 2.24.1

### Patch Changes

- Updated dependencies [0f6cd54]
  - @dyrected/core@2.24.1

## 2.24.0

### Patch Changes

- Updated dependencies [c8df2c9]
  - @dyrected/core@2.24.0

## 2.23.0

### Patch Changes

- Updated dependencies [8c8c654]
- Updated dependencies [6d67088]
- Updated dependencies [2dd2276]
  - @dyrected/core@2.23.0

## 2.22.0

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.22.0

## 2.21.0

### Patch Changes

- Updated dependencies [cfc9cf9]
  - @dyrected/core@2.21.0

## 2.20.1

### Patch Changes

- Updated dependencies [c63f9c9]
  - @dyrected/core@2.20.1

## 2.20.0

### Patch Changes

- Updated dependencies [282b113]
  - @dyrected/core@2.20.0

## 2.19.0

### Patch Changes

- 4ec4767: Add built-in Trash & Retention system and audit/roles field helpers across core, admin, SDK, and framework integrations:

  - **Core Trash & Retention**: Move deleted documents to internal `__trash` collection with deterministic IDs, freeing unique keys and keeping read paths clean. Configurable retention periods with automatic `dyrected:trash-purge` task runner integration.
  - **Audit & Schema Field Helpers**: Add `defineCreatedAtField`, `defineUpdatedAtField`, `defineCreatedByField`, `defineUpdatedByField`, and `defineRolesField` (with customizable `adminRole` authorization).
  - **Admin UI**: Add collection-level and global `/trash` views, 8-second undo toast on delete, media library trash support, empty trash confirmation dialog, and conflict drawer for "Restore with changes".
  - **Ecosystem**: Add `client.trash()` in `@dyrected/sdk`, `useTrash` in `@dyrected/react` and `@dyrected/vue`, `dyrected doctor` trash & retention diagnostics in `@dyrected/cli`, and secret-protected cron endpoints in `@dyrected/next`.

- Updated dependencies [4ec4767]
  - @dyrected/core@2.19.0

## 2.18.1

### Patch Changes

- Updated dependencies [6db29db]
  - @dyrected/core@2.18.1

## 2.18.0

### Patch Changes

- b3eefea: Make boolean filters behave the same on every adapter. The strings `"true"`/`"false"` are now coerced to booleans for fields declared as boolean (`coerceBooleanWhere`), where they previously matched nothing on SQLite and MongoDB and returned the wrong rows on Postgres for promoted columns. The shorthand `{ flag: false }` form also works on SQLite now.
- 1f0979c: Make `groupBy` aggregates return the same keys and values on every adapter. Group keys are normalized by field type (`"true"`/`"false"` for booleans, `"1"` for numbers, ISO strings for dates, `__unassigned__` for null), MySQL treats JSON null as SQL NULL and `avg` returns double precision, and Postgres and MySQL return promoted date columns as ISO strings. MySQL now accepts ISO timestamps written to promoted date and datetime columns, which previously failed.
- c9f015d: Fix bugs found by running the adapter contract suite against live databases. Postgres atomic `increment`/`decrement` no longer fails with "multiple assignments to same column data", and conditional `where` updates by id no longer collide on parameter numbers. MySQL and Postgres unique and compound indexes on collections with long names are now created (over-long index names are shortened with a stable hash instead of being silently rejected, which left `unique` unenforced). MongoDB compound indexes no longer fail when `sparse` is unset. The `money` field also gets its numeric list filter in the Admin.
- 6e18768: Close the remaining P0 integrity gaps. `findOne` now accepts a `where` filter (with `lock: "for-update"`) in addition to an `id`. The MongoDB adapter now generates string IDs like the SQL adapters, enforces `unique` fields and collection `indexes`, throws `DuplicateKeyError` on duplicate keys, and supports atomic `increment`/`decrement` and conditional `where` updates. MySQL promoted `select`, `radio`, `relationship` and `email` columns use bounded `VARCHAR` types. The adapter contract suite gains concurrency tests for unique inserts and conditional debits.
- 97f4d7b: Add transactional write hooks and exact money handling. Collections can define `hooks.beforeCommit`, which runs inside the write transaction with a writable `tx` so secondary writes commit or roll back with the document. Workflow transitions can define `onTransition`, run inside the transition transaction and given an optional request `input`. Fields accept `immutable: true`, which rejects any update that changes the value. The new `money` field (`defineMoneyField`) stores integer minor units, validates them on write, maps to `BIGINT` in SQL adapters, and is edited and displayed in major units in the Admin.
- Updated dependencies [5ab8e4f]
- Updated dependencies [b3eefea]
- Updated dependencies [1f0979c]
- Updated dependencies [c9f015d]
- Updated dependencies [6e18768]
- Updated dependencies [97f4d7b]
- Updated dependencies [02f1757]
  - @dyrected/core@2.18.0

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

## 2.16.0

### Minor Changes

- 89a696c: Schema Integrity, Physical Indexes & Atomic Concurrency

  - add duplicate key error handling, auto-migration for index creation, and expanded column lengths.
  - add production concurrency and fintech readiness specification with database adapter and documentation updates.

### Patch Changes

- Updated dependencies [89a696c]
  - @dyrected/core@2.16.0

## 2.15.0

### Patch Changes

- Updated dependencies [ff5c357]
- Updated dependencies [85a2ec4]
  - @dyrected/core@2.15.0

## 2.14.0

### Patch Changes

- Updated dependencies [53569d2]
  - @dyrected/core@2.14.0

## 2.13.6

### Patch Changes

- Updated dependencies [fc52534]
  - @dyrected/core@2.13.6

## 2.13.5

### Patch Changes

- Updated dependencies [9edddd0]
  - @dyrected/core@2.13.5

## 2.13.4

### Patch Changes

- Updated dependencies [7bff5af]
  - @dyrected/core@2.13.4

## 2.13.3

### Patch Changes

- Updated dependencies [8b23653]
  - @dyrected/core@2.13.3

## 2.13.1

### Patch Changes

- Updated dependencies [0b4d4cb]
  - @dyrected/core@2.13.1

## 2.13.0

### Patch Changes

- Updated dependencies [e950c6e]
- Updated dependencies [d96440d]
  - @dyrected/core@2.13.0

## 2.12.0

### Patch Changes

- Updated dependencies [cdc2abe]
- Updated dependencies [e601008]
  - @dyrected/core@2.12.0

## 2.11.0

### Patch Changes

- Updated dependencies [e0246ed]
  - @dyrected/core@2.11.0

## 2.10.1

### Patch Changes

- Updated dependencies [558341d]
- Updated dependencies [2720377]
  - @dyrected/core@2.10.1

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

- Updated dependencies [55d71f7]
- Updated dependencies [7cbb3cd]
  - @dyrected/core@2.10.0

## 2.9.0

### Patch Changes

- Updated dependencies [a484857]
- Updated dependencies [019a890]
  - @dyrected/core@2.9.0

## 2.8.3

### Patch Changes

- - **Lazy Database Connections**: Removed eager initialization in constructors for `@dyrected/db-postgres`, `@dyrected/db-mysql`, and `@dyrected/db-mongodb`. Network sockets, connection pools, and database creation queries are now deferred until the first actual query or explicit lifecycle call, preventing hanging sockets and timers when loading `dyrected.config.ts` during static builds (`nuxt build`, `next build`, type-generation, or CI pipelines).
  - **Graceful Disconnect & Teardown**: Added `disconnect(): Promise<void>` to `DatabaseAdapter` interface across all database adapters (`@dyrected/db-postgres`, `@dyrected/db-mysql`, `@dyrected/db-mongodb`, `@dyrected/db-sqlite`) and exported `closeAllPostgresClients()` from `@dyrected/db-postgres`.
  - **Nuxt Lifecycle Teardown**: Added a `close` hook in `@dyrected/nuxt` to automatically call `disconnect()` on active database adapters and flush cached client connection pools when Nuxt finishes building or shuts down.
- Updated dependencies
  - @dyrected/core@2.8.3

## 2.8.2

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.8.2

## 2.8.1

### Patch Changes

- Updated dependencies [38548a4]
  - @dyrected/core@2.8.1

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

## 2.7.1

### Patch Changes

- Updated dependencies [93b38db]
- Updated dependencies
  - @dyrected/core@2.7.1

## 2.7.0

### Patch Changes

- @dyrected/core@2.7.0

## 2.6.4

### Patch Changes

- Updated dependencies [be3da3f]
- Updated dependencies [b84943e]
  - @dyrected/core@2.6.4

## 2.6.3

### Patch Changes

- @dyrected/core@2.6.3

## 2.6.2

### Patch Changes

- @dyrected/core@2.6.2

## 2.6.1

### Patch Changes

- Updated dependencies [b011a89]
  - @dyrected/core@2.6.1

## 2.6.0

### Patch Changes

- Updated dependencies [42f007b]
  - @dyrected/core@2.6.0

## 2.5.65

### Patch Changes

- 812fef0: - Keep the edit-form change-password section inside the default tab when a collection has multiple tabs.
  - Populate nested join fields when the requested depth budget allows it, while leaving them unpopulated when depth is exhausted.
  - Reuse a shared Postgres client per connection URL so repeated adapter construction in dev servers does not exhaust database connections.
- Updated dependencies [812fef0]
  - @dyrected/core@2.5.65

## 2.5.64

### Patch Changes

- @dyrected/core@2.5.64

## 2.5.63

### Patch Changes

- Updated dependencies [42f92d0]
  - @dyrected/core@2.5.63

## 2.5.62

### Patch Changes

- Updated dependencies [a1b867e]
- Updated dependencies [16592a3]
- Updated dependencies [ee0e566]
- Updated dependencies [ee0e566]
- Updated dependencies [b3cccd2]
  - @dyrected/core@2.5.62

## 2.5.61

### Patch Changes

- Updated dependencies [b4a06ff]
- Updated dependencies [b9b900b]
- Updated dependencies [b9b900b]
  - @dyrected/core@2.5.61

## 2.5.60

### Patch Changes

- Updated dependencies [1c13fc0]
  - @dyrected/core@2.5.60

## 2.5.59

### Patch Changes

- Updated dependencies [8fe08dc]
  - @dyrected/core@2.5.59

## 2.5.58

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.5.58

## 2.5.57

### Patch Changes

- Updated dependencies [8e03174]
  - @dyrected/core@2.5.57

## 2.5.56

### Patch Changes

- Updated dependencies [9cb41d8]
  - @dyrected/core@2.5.56

## 2.5.55

### Patch Changes

- @dyrected/core@2.5.55

## 2.5.54

### Patch Changes

- @dyrected/core@2.5.54

## 2.5.53

### Patch Changes

- Updated dependencies [8e391a5]
  - @dyrected/core@2.5.53

## 2.5.52

### Patch Changes

- Updated dependencies [ea1d99d]
- Updated dependencies [ea1d99d]
  - @dyrected/core@2.5.52

## 2.5.51

### Patch Changes

- @dyrected/core@2.5.51

## 2.5.50

### Patch Changes

- Updated dependencies [08b7839]
  - @dyrected/core@2.5.50

## 2.5.49

### Patch Changes

- @dyrected/core@2.5.49

## 2.5.48

### Patch Changes

- Updated dependencies [7cdfb01]
  - @dyrected/core@2.5.48

## 2.5.47

### Patch Changes

- @dyrected/core@2.5.47

## 2.5.46

### Patch Changes

- @dyrected/core@2.5.46

## 2.5.45

### Patch Changes

- e94ec78: feat: add enterprise guide and implement table auto-initialization with improved admin authentication checks
- Updated dependencies [e94ec78]
  - @dyrected/core@2.5.45

## 2.5.44

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.5.44

## 2.5.43

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.5.43

## 2.5.42

### Patch Changes

- Updated dependencies [afa1ae0]
  - @dyrected/core@2.5.42

## 2.5.41

### Patch Changes

- Updated dependencies [8f9d96d]
  - @dyrected/core@2.5.41

## 2.5.40

### Patch Changes

- Updated dependencies [d5aa016]
  - @dyrected/core@2.5.40

## 2.5.39

### Patch Changes

- @dyrected/core@2.5.39

## 2.5.38

### Patch Changes

- @dyrected/core@2.5.38

## 2.5.37

### Patch Changes

- Updated dependencies [0b13e96]
  - @dyrected/core@2.5.37

## 2.5.36

### Patch Changes

- @dyrected/core@2.5.36

## 2.5.35

### Patch Changes

- @dyrected/core@2.5.35

## 2.5.34

### Patch Changes

- @dyrected/core@2.5.34

## 2.5.33

### Patch Changes

- @dyrected/core@2.5.33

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

- Updated dependencies [9fcf1e2]
  - @dyrected/core@2.5.32

## 2.5.31

### Patch Changes

- fa1ad68: feat: add workflow reference generation scripts, improve admin documentation, and implement dashboard testing utilities
- Updated dependencies [fa1ad68]
  - @dyrected/core@2.5.31

## 2.5.30

### Patch Changes

- Updated dependencies [1a2e552]
  - @dyrected/core@2.5.30

## 2.5.29

### Patch Changes

- @dyrected/core@2.5.29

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

## 2.5.27

### Patch Changes

- @dyrected/core@2.5.27

## 2.5.26

### Patch Changes

- Updated dependencies [7db84cc]
  - @dyrected/core@2.5.26

## 2.5.25

### Patch Changes

- Updated dependencies [ed94c3a]
  - @dyrected/core@2.5.25

## 2.5.24

### Patch Changes

- @dyrected/core@2.5.24

## 2.5.23

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.5.23

## 2.5.22

### Patch Changes

- @dyrected/core@2.5.22

## 2.5.21

### Patch Changes

- @dyrected/core@2.5.21

## 2.5.20

### Patch Changes

- @dyrected/core@2.5.20

## 2.5.19

### Patch Changes

- 3ae7315: feat: implement lazy database initialization with auto-creation support and update config loading template strategy
  - @dyrected/core@2.5.19

## 2.5.18

### Patch Changes

- Updated dependencies [09d6e92]
  - @dyrected/core@2.5.18

## 2.5.17

### Patch Changes

- Updated dependencies [bd0d9a3]
  - @dyrected/core@2.5.17

## 2.5.16

### Patch Changes

- Updated dependencies [414b005]
  - @dyrected/core@2.5.16

## 2.5.15

### Patch Changes

- Updated dependencies [356a7a5]
  - @dyrected/core@2.5.15

## 2.5.14

### Patch Changes

- @dyrected/core@2.5.14

## 2.5.13

### Patch Changes

- Updated dependencies [2961a9d]
  - @dyrected/core@2.5.13

## 2.5.12

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.5.12

## 2.5.11

### Patch Changes

- @dyrected/core@2.5.11

## 2.5.10

### Patch Changes

- Updated dependencies [4a6881b]
  - @dyrected/core@2.5.10

## 2.5.9

### Patch Changes

- Updated dependencies [a8fa0b7]
  - @dyrected/core@2.5.9

## 2.5.8

### Patch Changes

- refactor: type MediaPicker preview function with Media interface
- Updated dependencies
  - @dyrected/core@2.5.8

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

## 2.5.5

### Patch Changes

- Normalize version to 2.5.5 to align all `@dyrected/*` packages in a fixed release group. All packages now move together on every future release.
- Updated dependencies
  - @dyrected/core@2.5.5

## 2.3.5

### Patch Changes

- Updated the CLI DX
- Updated dependencies
  - @dyrected/core@2.5.2

## 2.3.4

### Patch Changes

- improve Nuxt server request URL handling
- Updated dependencies
  - @dyrected/core@2.5.1

## 2.3.3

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

- Updated dependencies
  - @dyrected/core@2.5.0

## 2.3.2

### Patch Changes

- 5dd7403: fix: resolve SSR data fetching and dynamic route rendering in Nuxt and SDK
- Updated dependencies [5dd7403]
  - @dyrected/core@2.4.1

## 2.3.1

### Patch Changes

- Updated dependencies
  - @dyrected/core@2.4.0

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

## 1.0.9

### Patch Changes

- d8e1f29: bump package versions and update export conditions for admin package
- Updated dependencies [d8e1f29]
  - @dyrected/core@1.0.9

## 1.0.8

### Patch Changes

- Updated dependencies
  - @dyrected/core@1.0.8

## 1.0.7

### Patch Changes

- Add functional exports for all database and storage adapters (e.g., mongodbAdapter, sqliteAdapter, s3Storage) to provide a more ergonomic API and fix runtime re-attachment errors in Nuxt.
- Updated dependencies
  - @dyrected/core@1.0.7

## 1.0.6

### Patch Changes

- Standardize framework integrations for Next.js and Nuxt. Refactor AI setup prompt into a Senior Content Architect mission with explicit architecture and discovery requirements. Fix CLI Nuxt template for zero-import architecture.
- Updated dependencies
  - @dyrected/core@1.0.6

## 1.0.5

### Patch Changes

- Updated dependencies
  - @dyrected/core@1.0.5

## 1.0.4

### Patch Changes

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

## 1.0.1

### Patch Changes

- bfc3468: Initial public release of the Dyrected CMS ecosystem.
- Updated dependencies [bfc3468]
  - @dyrected/core@1.0.1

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
