# Admin filters and lists: fix spec

Status: proposed. Written 29 December 2026 against `main` at `fea070a1`.

Every issue below was found while testing on SQLite in Chrome, at 1280×800 and 390×844. PostgreSQL, MySQL and MongoDB were not tested.

## Goal

An editor can trust what a filter or a board shows. Wrong results and unreachable records come first, then the things that only slow people down.

## Reproduce it

Add this collection to any app that uses the SQLite adapter. `breads` is any second collection with a few records.

```ts
defineCollection({
  slug: "samples",
  labels: { singular: "Sample", plural: "Samples" },
  admin: { useAsTitle: "name" },
  defaultView: "all",
  views: [{ slug: "all", label: "All", layout: "table", columns: [
    "name", "email", "notes", "qty", "active", "kind", "tags", "size",
    "due", "startsAt", "site", "bread", "extras", "createdAt",
  ] }],
  fields: [
    { name: "name", type: "text", label: "Name" },
    { name: "email", type: "email", label: "Email" },
    { name: "notes", type: "textarea", label: "Notes" },
    { name: "qty", type: "number", label: "Quantity" },
    { name: "active", type: "boolean", label: "Active" },
    { name: "kind", type: "select", label: "Kind", options: ["sweet", "savoury", "plain"] },
    { name: "tags", type: "multiSelect", label: "Tags", options: ["new", "popular", "seasonal"] },
    { name: "size", type: "radio", label: "Size", options: ["small", "large"] },
    { name: "due", type: "date", label: "Due date" },
    { name: "startsAt", type: "datetime", label: "Starts at" },
    { name: "site", type: "url", label: "Website" },
    { name: "bread", type: "relationship", label: "Bread", relationTo: "breads" },
    { name: "extras", type: "relationship", label: "Extras", relationTo: "breads", hasMany: true },
  ],
})
```

Create three records:

| name | qty | active | kind | tags | size | due | extras |
|---|---|---|---|---|---|---|---|
| Apple tart | 3 | yes | sweet | new | small | 2026-12-29 | none |
| Meat pie | 12 | no | savoury | popular, seasonal | large | 2027-01-05 | 1 bread |
| Plain roll | 0 | yes | plain | none | small | 2026-11-01 | 2 breads |

For the board (issue 3), use any kanban view and create more than 100 records in one column. For blocks (issue 4), use a blocks field whose block has a `required` text field.

## Order of work

| # | Issue | Severity | PR |
|---|---|---|---|
| 1 | "Does not contain" returns the opposite | Wrong results | A |
| 2 | List fields match nothing | Wrong results | A |
| 3 | Board "Load more" does nothing | Records unreachable | B |
| 4 | Fields inside blocks are not validated | Bad data gets published | C |
| 5 | Date calendar is cut off | Hard to use | D |
| 6 | Value box loses focus | Hard to use | D |
| 7 | "No results" is out of sight | Confusing | D |
| 8 | URL fields cannot be filtered | Missing | D |
| 9 | Created By / Updated By need an ID | Missing | D |
| 10 | Media library test never finishes | Tooling | E |
| 11 | Two email template tests fail | Tooling | E |

Do PR E early if you can, so the other PRs can run the whole admin test suite.

## 1. "Does not contain" returns the opposite

**Seen:** `Name does not contain "pie"` showed only "Meat pie".

![Does not contain "pie" listing only Meat pie](admin-filters-screenshots/01-does-not-contain.png)

**Cause:** `translateColumnFilter` in `packages/admin/src/pages/collections/views/build-server-where.ts` has no `notILike` case, so it falls to the default, which is `contains`. The query language has no "not contains" operator either.

**Change:**
- Add `not_contains` to `WhereOperatorName` and `WhereOperator` in `packages/core/src/utils/parse-where.ts`.
- Support it in every place that reads a where clause: the SQL builder, `where-match.ts`, `where-sanitizer.ts`, the MongoDB adapter and the conformance memory adapter.
- Map `notILike` to it in the admin.
- Make the default case return no condition for an operator it does not know, and log it. A silent `contains` is how this happened.

**Done when:**
- `does not contain "pie"` returns the rows without "pie", including rows where the field is empty.
- A conformance case covers `not_contains`, and it passes on every adapter.
- The operator is in the query docs and the skill reference.

## 2. List fields match nothing

**Seen:** filtering `Tags` (multi-select) by `new` returned 0 rows, though one row had that tag. Filtering `Extras` (relationship, `hasMany`) also returned 0. Against the API, `{ tags: { in: ["new"] } }` returned 0 and `{ tags: { contains: "new" } }` returned 1.

![Tags filtered by "new" with no rows, and no message in view](admin-filters-screenshots/02-tags-and-no-results.png)

**Cause:** `in` becomes SQL `column IN (...)`, which compares the whole stored JSON array with each value.

**Change:** `in` and `not_in` on a list field must compare each item: `in` matches when any item is in the values, and `not_in` when none is. Fix it where the adapter knows the field is a list, not in the admin, so REST callers get the same answer.

Do not use `contains` as a shortcut. It matches parts of values, so `new` would match `renewal`.

**Done when:**
- `in` and `not_in` work for `multiSelect` and `hasMany` relationships on SQLite, PostgreSQL, MySQL and MongoDB, with a conformance case for each.
- "Is any of" and "Is not" in the filter return the right rows.

## 3. Board "Load more" does nothing

**Seen:** with 107 orders in one column, **Load more (100 of 107)** left the column at 100.

**Cause:** in `views/kanban/use-grouped-view-data.ts`, `loadMore` calls `query.refetch()`, and the query function always fetches page 1 (`PAGE_SIZE` is 100).

**Change:** fetch and append the next page for that column, for example with an infinite query. Keep optimistic drag moves, search, filters and sort working. The table's grouped view uses the same hook, so check it too.

**Done when:** a test that fails today passes, every card can be reached, and the button disappears once all are loaded.

## 4. Fields inside blocks are not validated

**Seen:** a page with an empty required heading inside a block published.

**Cause:** `buildSchemaShape` in `components/forms/utils.ts` uses `z.array(z.any())` for blocks.

**Change:** validate each block against the fields of its `blockType`, including blocks named through `blockReferences`. Skip fields hidden by `admin.condition`. Check whether the API validates block fields too, and report what you find.

**Done when:**
- A missing required field in a block stops publishing.
- The error list names the block, clicking the error opens it, and the closed row shows the warning mark.
- Drafts still save as they do today.

Existing documents with invalid blocks will now show errors on their next publish. Say so in the changeset.

## 5. Date calendar is cut off

**Seen:** the Saturday column and the next-month arrow are clipped, on desktop and phone.

| Desktop | Phone |
|---|---|
| ![Calendar cut off on desktop](admin-filters-screenshots/05-calendar-desktop.png) | ![Calendar cut off on a phone](admin-filters-screenshots/05-calendar-phone.png) |

**Cause:** the Filter popover in `views/table/data-table-filter-menu.tsx` is fixed at `dy-w-64`.

**Change:** let the popover size to the calendar while a date field is selected.

**Done when:** all seven days show at 1280 and 390 wide, and the popover stays inside the screen.

## 6. Value box loses focus

**Seen:** after clicking a field with the mouse, focus moves off the **Enter a value…** box, so typing does nothing.

**Change:** focus the box when a field is picked.

**Done when:** click **Filter**, click **Name**, type, press Enter, and the filter applies.

## 7. "No results" is out of sight

**Seen:** a filter with no matches leaves a blank table (see the screenshot under issue 2).

**Likely cause:** `views/table/data-table.tsx` already prints "No results." centred across every column. On a table wider than the screen, the centre is off to the right. Confirm this first.

**Change:** keep the message centred in the visible area, and add a **Clear filters** button when filters or search are on.

**Done when:** the message is visible without scrolling sideways, on desktop and phone.

## 8. URL fields cannot be filtered

**Cause:** `buildColumnMeta` in `views/build-view-columns.tsx` gives no filter type to `url` fields.

**Change:** treat `url` as text. A URL field can store an object with a link and a label, so check what the filter should match and match the link.

**Done when:** URL fields are in the Filter menu and **contains** finds a row by part of its link.

## 9. Created By and Updated By need an ID

**Seen:** both offer a text box, and the stored value is an ID such as `usr_YzFHQZ02jcjFwU6T`.

**Change:** offer the same searchable picker a relationship field uses, listing users by name. Editors who cannot read the users collection should not see these two fields in the menu.

**Done when:** picking a person filters to the records they created or updated.

## 10. Media library test never finishes

**Seen:** `components/media/__tests__/media-library-dialog.test.tsx` keeps one worker busy and never ends. It does the same on `main` before PR #104.

**Change:** find the render loop. If the component has it, fix the component, not only the test.

**Done when:** `pnpm --filter @dyrected/admin exec vitest run` finishes.

## 11. Two email template tests fail

**Seen:** "clicking Revert to Default restores code-defined template" and "opens test email dialog and submits test dispatch" in `email-template-editor.test.tsx` fail with and without PR #104.

**Change:** find out whether the component or the test is wrong, and fix that one.

**Done when:** both pass.

## For every PR

- Work in a git worktree and open the PR into `main`.
- Add a test that fails before the fix.
- Run `vitest run` and `tsc --noEmit`. Rebuild `@dyrected/core` before testing admin changes that depend on it.
- For screen changes, check screenshots at 1280×900 and 390×844.
- Add a changeset. Update the docs and the skill reference where behaviour changes.

## Not in this spec

These are ideas, not faults: column totals on the board, adding a card from a column, one-tap board filters, and touch dragging on phones (not tested). Test touch dragging before deciding whether it needs work.
