# Admin UI: flaws and improvements

**Date:** 2026-12-26
**Status:** Items 1 to 19 are released in 2.37.0. Items 20 to 28 are on `main` or in the follow-up work, and waiting for a release. See [Progress](#progress).
**Scope:** `packages/admin`, plus two items that need `packages/core`.

## Progress

Last updated 27 December 2026. The item descriptions below record what was seen before the work; they do not describe the admin as it is now.

| Items | State | Notes |
|---|---|---|
| 1 to 9 | Released | Trash still has the gaps in items 20 to 22. |
| 10 to 15 | Released | Export moved into the header's "More actions" menu. |
| 16 | Released | Number steppers show only when a field has both `min` and `max`. |
| 17, 18, 19 | Released | SQLite booleans were tested. The PostgreSQL and MySQL adapter tests pass too (MongoDB skipped). |

### Also shipped in PR #88

Added from review while the work was under way:

- **Edit screen:** a rail on the right for Layout, Activity and Preview, tabs and a breadcrumb that stay pinned, one header and a bottom publishing bar on phones, and white fields on a tinted page.
- **Publishing:** one Activity panel in place of history and workflow, optional review lock and second approver, and **Compare to live** with a side-by-side page view.
- **Fields:** "Open in a new tab" and "Don't let search engines follow it" on links, `admin.position: "sidebar"`, and 12-hour times.
- **Security:** a client can no longer send publishing data in a save, plus the other gaps found in code review.

## Follow-up items

Merged in PR #94, 26 December 2026. Not released.

| Item | What was wrong | What changed |
| --- | --- | --- |
| 20 | A failed Trash load said "Trash is empty". | Shows the reason and **Try again**. |
| 21 | A search with no matches read as an empty Trash. | Says nothing matches, with **Clear search and filters**. |
| 22 | "Deleted by" showed a user ID. | The API returns `deletedByName`. |
| 23 | An outside click closed the CSV import dialog. | It stays open, and can't be closed while importing. |
| 24 | **Duplicate** copied unique values, so it failed. | Asks for the title and unique values; `admin.onDuplicate` changes that per field. |
| 25 | With the live preview open, the edit screen's tool rail sat off the right edge (seen in production on 2.37.0). | The form column takes what the preview and rail leave. |
| 26 | Small touch targets, and the Trash table hid columns on tablets. | Buttons, checkboxes, list titles and chips are larger on touch; Trash uses cards below 1024px. |
| 28 | Accepting an invitation only asked for a password. | `auth.inviteFields` adds fields such as name and job title; the admin's invite button also respects `auth.urls.invite`. |

## Finished after PR #95

27 December 2026. Part of this is in commit `0e52fa77` on `main`; the rest is on `feat/admin-ui-finish`.

| What | Change |
| --- | --- |
| 27 | **Form layout** opens beside the form like **Activity**, and the form reorders as you drag. Below 1024px it replaces the form. |
| Dates | Type a date, or pick month and year from lists. Times use hour, minute and am/pm lists. |
| Passwords | A show and hide button on the sign-in, setup and invitation screens. |
| Compare to live, stage 2 | The two pages scroll together and changes are outlined. A site needs the new SDK release for this. |
| Compare to live width | The **Page** view was stuck narrow in 2.37.0, because `cn()` did not merge classes with a screen-size prefix. |
| MySQL | True and false fields read back as `1` and `0` after an update. |
| Keyboard and touch | Named the unnamed buttons, and made tabs and sidebar rows larger on touch. |

Screenshots are in [admin-ui-screenshots](admin-ui-screenshots/README.md).

## Still to check

- A real phone and a screen reader. These have not been tried.
- **Compare to live** on a real site. Token preview mode passed on a demo site only.

## How this was found

The flaws were seen while taking screenshots of the real admin for the website, using a demo café project, at desktop width (about 1280) and phone width (about 390). Code references point at `packages/admin/src` on `main`. The screenshots came from the released admin the website installs, so check each item still reproduces before fixing it.

Each item says what was seen, the cause, and the change. "Cause not confirmed" means the screen showed it but the code has not been traced far enough.

**Not covered:** dark mode, tablet widths, sign-in and setup screens, rich text and block editors, relationship pickers, long lists, keyboard and screen reader use. This is a list of what was noticed, not an audit.

## Priority 1: broken or unreachable

### 1. The publish menu arrow is invisible

- **Seen:** an empty white box beside **Publish**, on desktop and phone. It reads as a rendering error, and editors will not know there are more actions behind it.
- **Cause:** in `components/workflow/workflow-transition-controls.tsx` (around line 440), the arrow button uses `variant="ghost"` with `dy-text-primary-foreground`. That is white text with no `dy-bg-primary` behind it.
- **Change:** give it the same background as the main button, with a thin divider between them. When the menu has nothing in it, hide the arrow instead of showing a disabled one.

### 2. Import does not fit a phone

- **Seen:** the CSV import dialog is wider than a 390 screen. The column mapping could only be captured at 560.
- **Cause not confirmed:** likely the fixed `dy-w-[200px]` select (`components/ui/csv-importer.tsx:436`) and the `dy-min-w-max` preview table (line 511) stretching the dialog.
- **Change:** stack each column name above its select below `sm`. Let only the preview table scroll sideways, inside its own box.

### 3. Restore is off screen in Trash on a phone

- **Seen:** at 390, the trash table pushes **Restore** past the right edge. Restoring is the reason to open Trash.
- **Cause:** `pages/trash/trash-view-table.tsx` renders one table at every width.
- **Change:** below `md`, show each item as a card: title, who deleted it and when, days left, and a full-width **Restore** button.

### 4. Some actions only appear on hover

- **Seen in code:** folder actions use `dy-opacity-0 group-hover/item:dy-opacity-100` (`components/media/folder-tree.tsx:200`), and media card selection does the same (`components/media/media-card.tsx:179`). A touch screen has no hover.
- **Change:** show these controls always on touch devices (`@media (hover: none)`), and on keyboard focus everywhere.

### 5. The menu button floats over page content

- **Seen:** on phones, the hamburger sits on top of headings and toolbars.
- **Cause:** it is `dy-fixed dy-top-2 dy-right-2` with no header behind it (`components/layout/admin-shell.tsx`, around line 1737). The header that used to hold it is commented out.
- **Change:** bring back a slim sticky top bar with the menu button and the page title. Delete the commented-out markup.

## Priority 2: confusing

### 6. History shows stored values, not what the editor saw

- **Seen:** field names such as `guests` and `at`, a date as `2026-12-31T10:00:00.000Z`, and a timestamp with seconds that wraps.
- **Cause:** `pages/collections/edit-page.tsx` (around lines 1845 to 1895) prints `diff.field` and `String(value)` directly.
- **Change:** use the field's label, and format values with the same renderer the table uses (`components/ui/render-cell.tsx`). Show relative time, with the full date on hover. Name the person, not only a username.

### 7. Editors see developer messages

- **Seen:** "Media storage is not set up... Ask your developer" sits first on the dashboard.
- **Cause:** `pages/dashboard/dashboard.tsx` (around line 378) adds it for everyone.
- **Change:** show setup problems to admins and developers. Show an editor only what they can act on.

### 8. The dashboard prints raw values

- **Seen:** status pills read `new` and `baking`, and records without a date read "Recently".
- **Cause:** `getStatusLabel` returns the stored value (`pages/dashboard/dashboard.tsx:108`), and `formatRelativeDate` returns "Recently" when there is no date (line 88).
- **Change:** use the option's label and colour. Leave the time out when there is none.

### 9. Toolbar icons have no names on a phone

- **Seen:** the edit screen shows a row of icons (new, view, workflow, history, trash, info) with no text.
- **Change:** keep **Publish** visible and move the rest into one menu with icon and label. **Move to trash** goes last, set apart.

### 10. One control, three names

- **Seen:** the column or field chooser is **View** on lists and **Fields** on board and cards. **View** also means something else on the edit screen (`edit-page.tsx:1261`).
- **Change:** call the chooser **Fields** everywhere. Rename the edit screen action to say what it opens.

### 11. Search, Filter and Sort look disabled

- **Seen:** faint dashed borders and pale text, next to solid buttons.
- **Change:** use the normal input and button styles. Save dashed borders for "add something here".

### 12. Trash sits one slip away from Edit

- **Seen:** every table row prints **Edit | Move to trash | Duplicate** under its title, which is also noisy.
- **Change:** make the row open the record, and put the other actions in a `⋯` menu, as board cards already do.

### 13. Board cards show values with no meaning

- **Seen:** a card reads `Kemi Adeyemi`, `2 banana bread`, `9000`, while the total above reads `NGN 34,800.00`.
- **Cause:** a number field with no `admin.format` is printed as stored (`lib/format.ts:89`).
- **Change:** group thousands by default. Show a small label for any card field that is not text. Document `admin.format` for currency beside metrics.

## Priority 3: polish

### 14. Page headers are built differently

- **Seen:** Media's buttons are much larger than a collection's. The primary button is sometimes in the middle, with **Trash** after it. **Export** drops to a second row. "Collection: Orders" repeats the heading (`pages/collections/views/operational-view-page.tsx:540`).
- **Change:** one page header component with one button size, the primary action last, occasional actions (import, export, refresh, trash) in a menu, and no subtitle that repeats the title.

### 15. A phone screen is mostly controls

- **Seen:** on the board, the heading, buttons, three total cards, search, filter and fields fill the screen. The first order card is at the bottom edge.
- **Change:** on phones, put totals in one scrollable row, and search, filter and fields behind one button.

### 16. Forms stretch too wide

- **Seen:** on desktop, a price input with stepper buttons spans the full page.
- **Change:** cap form width, and size number and date inputs to their content. Offer steppers only where `step` or `min` and `max` make them useful.

### 17. Media names are unreadable

- **Seen:** `wheat-bread-17...`, `coconut-bread-...`: the upload suffix takes the space.
- **Change:** show the title or original file name, keep the extension, and mark items missing alt text on the card.

## Needs core

### 18. An action cannot depend on the record

- **Seen:** **Start baking** appears on orders already baking and collected.
- **Cause:** actions accept role rules (`access`) only (`packages/core/src/types/views.ts`, `ActionConfigBase`).
- **Change:** add a condition on the record, using the same expression form as field conditions, checked in the admin and again on the server.

### 19. History records an internal value with SQLite

- **Seen:** an update lists `affectedRows` as a changed field, and a true or false value can show as `1`.
- **Change:** leave driver results out of the audit snapshot, and store values as the field's own type. Add a test per database adapter.

## Suggested order

1. Items 1, 4, 5: small, and they affect every editor.
2. Items 2, 3, 9: phone use.
3. Items 6, 7, 8, 19: trust in what the screen says.
4. Items 10 to 14: one consistent toolbar and table.
5. The rest.

## Done when

- At 390, 768 and 1280, no screen scrolls sideways except inside a table or board.
- Every action is reachable by touch and by keyboard.
- No screen shows a field name, stored option value or ISO date where a label exists.
- Screenshots of the list, edit, board, history, trash, import and media screens are taken at all three widths and compared before and after.
