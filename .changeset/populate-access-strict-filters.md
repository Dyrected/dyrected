---
"@dyrected/core": minor
"@dyrected/sdk": minor
"@dyrected/knowledge": patch
---

Close the access bypass in populated relationships, reject filters that name a field that cannot be used, and make field-level API errors reach the Admin.

**Security (behavior change): populated relationships follow access rules**

- Reading a document at `depth` 1 or more used to hydrate every related document without looking at the related collection's `access.read`. A collection with `read: false` returned 403 when fetched directly but returned its full document when reached through a relationship on a readable collection (for example `posts.author`, `pages.hero` or a `url` field's internal link).
- Hydration now checks the related collection's `access.read` for the current viewer, and its field-level `access.read` rules. A related document the viewer may not read stays as its bare ID (`author: "per_123"`); one they may read is populated as before. Row-level rules (a rule that returns a filter) are applied per document. Joins follow the target collection's list rule, so a refused join is empty with `totalDocs: 0`, and a row filter is part of the query, so counts and paging stay accurate.
- Upgrade note: if a related document stopped appearing on your public pages, that collection's `access.read` is the reason. Collections with no `access.read` are open and behave as before.
- Server-side callers that build `PopulationService` themselves are unchanged (they pass no viewer and see everything); only requests handled by the API are checked.

**Changed (breaking): a filter on an unusable field is a 400**

- A `where` that names a field that does not exist, or one that cannot be filtered (`admin.filterable: false`, or a `password`, `richText`, `json`, `file` or `join` field), now fails with `400 INVALID_WHERE`, a message naming the field, and `fields: [...]`. Before, the condition was silently dropped, so `where[staus][equals]=live` returned every document. The same applies to each aggregate's `where`, and to filtering a collection with `admin.filterable: false`.
- To keep an older client working while you fix it, set `strictFilters: false` in `dyrected.config.ts`. Unusable conditions are then dropped as before and listed in an `x-dyrected-ignored-filters` response header. The Admin only builds filters from filterable fields and is not affected.

**Fixed: field errors from the API never reached the form**

- `DyrectedError.errors` was always empty: the SDK passed the response's `code` in its place. It is now built from the response (`errors` array, or the single `field` of a `409 UNIQUE`), and the code is available as `error.code`. The Admin already applied `error.errors` to the matching input, so a duplicate `slug` now shows its message next to the `slug` field.
- `DyrectedError`'s constructor takes `code` as a fourth argument; the third stays the `errors` list.
