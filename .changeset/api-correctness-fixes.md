---
"@dyrected/core": minor
"@dyrected/sdk": minor
"@dyrected/db-postgres": minor
"@dyrected/db-mongodb": minor
"@dyrected/storage-cloudinary": minor
"@dyrected/knowledge": patch
---

Fix API behavior that silently returned the wrong thing: a leaked credential, a filter that vanished, a global that lost its fields, and seeding that never ran.

**Security: credentials no longer leak through populated relationships**

- A relationship to an auth collection (for example a post whose `author` points at `__admins`) returned the author's password hash and lockout fields when read at `depth` 1 or more, even on a public collection. Auth collections are now stripped wherever they are populated. The same helper now backs every place that returns an auth document.
- Not fixed here: populated documents still ignore the **target** collection's `access.read`. A `read: false` collection can be read through a relationship from a collection that is readable. This changes what existing sites return, so it is tracked separately in the hardening spec.

**Fixed: a broken `where` returned every document**

- `where` now accepts the bracket form (`?where[slug][equals]=home`, `where[or][0][...]`, `where[status][in][]=a`) as well as JSON. Anything unreadable returns `400 INVALID_WHERE` instead of being ignored. Filters on fields that do not exist, or are `admin.filterable: false`, are still dropped, as before.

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
