# Admin UI: flaws and improvements

**Date:** 2026-12-26
**Status:** Items 1 to 9 and 19 are built. Of item 16, the form width is done. The rest are proposed.
**Scope:** `packages/admin`, plus two items that need `packages/core`.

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
