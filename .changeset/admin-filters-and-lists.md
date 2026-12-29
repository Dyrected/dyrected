---
"@dyrected/core": minor
"@dyrected/db-sqlite": patch
"@dyrected/db-postgres": patch
"@dyrected/db-mysql": patch
"@dyrected/admin": patch
---

Fixes filtering, board pagination, block validation, and two failing admin tests:

- Add the `not_contains` query operator (case-insensitive, keeps null and missing rows) across `parseSqlWhere`, `parseMongoWhere`, `where-match.ts`, and the conformance memory adapter. The admin's **Does not contain** filter now maps to `not_contains`, and unknown operators warn and return no condition instead of falling back to `contains`.
- Fix `in` and `not_in` on list fields (`multiSelect` and `hasMany` relationships) in SQLite, PostgreSQL, MySQL, and the conformance memory adapter to compare individual items instead of the whole JSON array, without substring matching.
- Match `url` fields against their link value when stored as objects in SQL adapters and client-side table filtering.
- Fix kanban **Load more** to fetch and append the next page instead of refetching page 1, keeping loaded pages intact across query invalidations.
- Validate fields inside `blocks` (including `blockReferences`) on both the client and the server (`CollectionService.create`/`update` for non-workflow collections and `transitionWorkflow` when publishing), skipping fields hidden by `admin.condition` and allowing drafts/autosave to save with incomplete blocks. Show the block label and index in the admin error list. Existing documents with invalid blocks will now show validation errors when publishing or updating a blocks field.
- Size the filter popover to fit the calendar when a date field is selected, refocus the filter value input after choosing a field, keep the table **No results.** message centered in view with a **Clear filters** button when filters or search are active, allow filtering `url` fields, and use the searchable user picker for `createdBy` and `updatedBy` (hidden when the current user cannot read the users collection).
- Fix the `media-library-dialog` test mock and placeholder check so the full admin test suite terminates, and update the two failing `email-template-editor` tests.
