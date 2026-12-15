---
"@dyrected/core": minor
"@dyrected/sdk": minor
"@dyrected/knowledge": patch
---

Reject filters that name a field that cannot be used, and make field-level API errors reach the Admin.

**Changed (breaking): a filter on an unusable field is a 400**

- A `where` that names a field that does not exist, or one that cannot be filtered (`admin.filterable: false`, or a `password`, `richText`, `json`, `file` or `join` field), now fails with `400 INVALID_WHERE`, a message naming the field, and `fields: [...]`. Before, the condition was silently dropped, so `where[staus][equals]=live` returned every document. The same applies to each aggregate's `where`, and to filtering a collection with `admin.filterable: false`.
- To keep an older client working while you fix it, set `strictFilters: false` in `dyrected.config.ts`. Unusable conditions are then dropped as before and listed in an `x-dyrected-ignored-filters` response header. The Admin only builds filters from filterable fields and is not affected.

**Fixed: field errors from the API never reached the form**

- `DyrectedError.errors` was always empty: the SDK passed the response's `code` in its place. It is now built from the response (`errors` array, or the single `field` of a `409 UNIQUE`), and the code is available as `error.code`. The Admin already applied `error.errors` to the matching input, so a duplicate `slug` now shows its message next to the `slug` field.
- `DyrectedError`'s constructor takes `code` as a fourth argument; the third stays the `errors` list.
