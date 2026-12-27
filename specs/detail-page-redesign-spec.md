# Collection detail page: field audit and redesign spec

**Date:** 2026-12-26
**Status:** Proposed (awaiting review before implementation)
**Scope:** `packages/admin/src/pages/collections/detail-page.tsx`, `packages/admin/src/components/detail/*`, `packages/admin/src/pages/collections/views/record-peek-drawer.tsx`, and `packages/core/src/detail.ts` + `packages/core/src/types/detail.ts`.

---

## 1. Goal

Make the default single-collection detail page look intentional and cohesive instead of a patchwork of mismatched cards, fix every field type that renders poorly or falls back to raw values, and evaluate **horizontal label-value display** inspired by Craft CMS and modern admin interfaces (Stripe, Linear, Filament, Directus, Strapi, Payload, Sanity).

Implementation will keep the existing Dyrected admin design language (no Hallmark restyle, no added motion) and follow these skills during execution:
- `ui-consistency`: finding-patterns first, then implementing, then verifying.
- `ui-ux-behaves`: `ui-ux-dialog` for dialogs, `ui-ux-table` for repeat/join tables and row actions, `ui-ux-passive` for status and notices, `ui-ux-form` for inline editors.
- `unslop-anything`: review changed screens last and report findings before fixing anything extra.
- `humanizer`: run on any new or changed interface copy.

---

## 2. How Craft CMS and other apps structure detail pages

### Craft CMS (Entry Editor / CP)
Craft splits the screen into two distinct, disciplined zones rather than scattering cards in a generic 12-column grid:
1. **Main content pane (left, ~70–75% width):** Structured tabs or sections containing content fields. Supports **field width percentages** (25%, 50%, 75%, 100%) so short related fields sit side-by-side when explicitly grouped, plus **Horizontal Rule** and **Line Break** UI elements to separate groups cleanly without heavy card borders around every field.
2. **Metadata sidebar (right, ~25–30% width):** Dedicated native column for operational record metadata — Status, Post Date, Expiry Date, Author, Slug, ID, timestamps, and revision notes. Everything in the sidebar is compact and scannable as tight horizontal label-value rows.

### Other apps and headless CMSs

| Product | Primary layout | Label-value orientation | Why it feels cohesive |
| :--- | :--- | :--- | :--- |
| **Craft CMS** | Main content pane + right metadata sidebar | Stacked inputs in main pane; compact horizontal rows in metadata sidebar | Clear separation between *content you read/write* and *facts about the record* |
| **Stripe Dashboard** | Header + summary strip + main detail sections + right sidebar | **Horizontal definition lists (`dl`)** with subtle bottom dividers for structured properties; stacked for long prose/tables | Predictable left label column (fixed width ~35–40% or `160–200px`) lets the eye scan down a single vertical line |
| **Linear** | Main reading column (title + body + activity) + right properties rail | **Two-column horizontal key-value rows** in the right rail (`Label` left, pill/avatar/date right) | Zero nested card clutter; flat borders and consistent spacing |
| **FilamentPHP Infolists** | `Split` (main + sidebar) with `Section` cards and `TextEntry` | Configurable inline/horizontal or stacked; consistent `—` placeholder for empties | Single typography scale, badge system, and empty-state placeholder across all entries |
| **Directus / Strapi / Payload / Sanity** | Main content column + collapsible/fixed right document sidebar | Stacked for wide/rich inputs; compact horizontal pairs for sidebar metadata | One predictable page skeleton regardless of collection schema |

### Takeaway for Dyrected
The "patchwork" feel on our current detail page happens because:
1. The default generator (`generateDefaultDetailSchema`) puts arbitrary fields into a 4-column card labeled **Overview** (up to 5 fields, skipping `relationship`, dropping `row`, ignoring system timestamps/ID) and dumps everything else into a single 8-column card in a loose 2-up grid.
2. Every field sits inside the same stacked label-above-value block regardless of whether it is a 3-letter boolean, a price, a date, or a 10-paragraph rich text article.
3. Different field types use different visual vocabularies (different badge components, raw ISO dates, unformatted numbers, hardcoded hash links, raw field keys in repeat tables).

---

## 3. Recommended layout redesign

### Page anatomy

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Breadcrumb: ‹ Collection   Record title       [Actions ▾] [Preview] [Edit]│
│ Title  [Status badge]                                        [‹] [›]    │
├───────────────────────────────────────────────┬─────────────────────────┤
│ MAIN CONTENT (lg:col-span-8)                  │ DETAILS RAIL (lg:col-4) │
│                                               │                         │
│ Primary card / sections                       │ Compact metadata rows   │
│  • Hero media / rich content / prose stacked  │  Status      [Published]│
│  • Short scalar fields in horizontal          │  Category    [Bread]    │
│    definition-list rows (label | value)       │  Featured    Yes        │
│    with subtle hairlines between rows         │  Publish at  31 Dec 2026│
│  • Repeats / joins / blocks as full-width     │  ─────────────────────  │
│    contained sections inside the main column  │  ID          doc-123 [⧉]│
│                                               │  Created     2d ago     │
│                                               │  Updated     10m ago    │
└───────────────────────────────────────────────┴─────────────────────────┘
```

### When to use horizontal vs. stacked label-value layout

A single global rule eliminates guesswork and makes every collection feel intentional:

| Field category | Layout orientation | Rationale |
| :--- | :--- | :--- |
| **Scalar fields** (`text` short, `email`, `url`, `icon`, `number`, `money`, `date`, `datetime`, `time`, `boolean`, `select`, `radio`, `multiSelect`, single `relationship`, `color`) | **Horizontal (`dl` row)** — fixed-width muted label on the left (`sm:dy-w-44` or `1fr / 2fr` grid in main column; `2fr / 3fr` or `justify-between` in sidebar), value on the right/second column, subtle bottom hairline (`dy-border-b dy-border-border/40`) | Aligns values along a clean vertical axis; feels like Stripe/Craft/Linear; dense without crowding |
| **Compact multi-value fields** (`multiSelect`, `relationship` `hasMany` with small chips, tag lists) | **Horizontal** — label left, wrapping chip row right | Stays scannable and saves vertical height |
| **Long / block fields** (`textarea`, `richText`, `blocks`, `array`, `join`, `json`, `object` key-value table, multi-image gallery) | **Stacked** — label on top, full-width value underneath | Gives prose, tables, galleries, and block builders room to breathe |
| **Inline editing active** | **Stacked** (temporarily while editing) | Prevents cramped inputs inside narrow value columns |
| **Mobile (`< sm`)** | **Stacked** inside main column; compact horizontal rows kept in metadata rail where short | Avoids awkward wrapping on 390px viewports |

### Schema support for orientation
Add an optional `layout?: "horizontal" | "vertical" | "auto"` option on:
- `DisplayFieldOptions` (per field override)
- `DetailSectionOptions` (default orientation for children in that section)

Default behavior is `"auto"` (scalar → horizontal, long/block → stacked). Existing custom `detail` schemas continue to work without breaking changes.

### Sidebar metadata conventions (Craft CMS-inspired)
Update `generateDefaultDetailSchema(schema)` so the right-hand rail consistently includes:
1. Schema-driven metadata fields (status/workflow select, radio, boolean, date/datetime, single-value non-upload relationship).
2. A subtle divider separating schema fields from system metadata.
3. Built-in record metadata: Record ID (with copy button), `createdAt`, `updatedAt` (formatted with relative time and full date tooltip). Moving ID out of the subtitle line declutters the page header.
4. Remove the arbitrary `sidebarFields.length < 5` cap or replace it with a sensible classification so collections with 6 metadata fields don't split awkwardly between sidebar and main.
5. Flatten `row` layout fields (`field.type === "row"`) instead of silently skipping them because they have no `field.name`.

### Surface & visual discipline
- Replace heavy `dy-rounded-2xl dy-shadow-sm` nested cards with Dyrected's cleaner card/border tokens (`dy-rounded-lg` or `dy-rounded-xl`, `dy-border dy-border-border/60`, subtle header bar or simple section title).
- No extra shadows on inner blocks (`array`, `blocks`, `object`, repeat tables); rely on border hairlines and muted backgrounds.
- Use `dy-divide-y dy-divide-border/40` inside horizontal definition-list sections instead of putting big gaps between floating label-value pairs.
- Move `collection.actions` (`type: "header"`) into the `DetailHeader` action cluster (instead of rendering a separate floating row inside `DetailRenderer`).
- Keep `DetailHeader` responsive on phones: primary **Edit** action stays visible; overflow actions collapse cleanly into a menu, matching item 9 and item 14 of [admin-ui-improvements-spec.md](file:///Users/busola/Work/dyrected/specs/admin-ui-improvements-spec.md).

---

## 4. Field-by-field audit (every type in `Field`)

Audited against `packages/core/src/types/schema-core.ts` (`Field` union), `packages/core/src/detail.ts` (`generateDefaultDetailSchema`), `packages/admin/src/components/detail/detail-field-renderer.tsx`, and `packages/admin/src/components/ui/render-cell.tsx`.

| # | Field type | Current detail page behavior | Gap / bug found | Target behavior |
| :- | :--- | :--- | :--- | :--- |
| 1 | `text` | Raw `String(val)` | Ignores `fieldDef.admin.format` (`uppercase`, `lowercase`, `capitalize`, `code`, `truncate`, `mask`) | Apply `formatText(val, fieldDef.admin.format)` and monospace badge for `code` format |
| 2 | `textarea` | Raw `String(val)` in single-line `<span>` | Line breaks collapse because no `dy-whitespace-pre-line` | Stacked layout with `dy-whitespace-pre-line dy-leading-relaxed` and `admin.format` support |
| 3 | `email` | Plain text unless `display: "email"` is set | Not clickable by default | Auto-render `mailto:` link with `Mail` icon (match `displayVariant === "email"`) |
| 4 | `url` | Plain text unless `display: "url"` / `"link"` is set | Not clickable by default | Auto-render external link via `getLinkSpec` (same helper as `RenderCell`) |
| 5 | `icon` | Plain string name (e.g., `"star"`) | Not rendered as an icon | Render icon via `resolveAdminIcon` + label name (same as `RenderCell`) |
| 6 | `date` | Raw ISO string (e.g., `2026-12-31T10:00:00.000Z`) | Only formatted when `options.display` is explicitly passed | Auto-format via `formatDate(val, fieldDef.admin?.format, "date")`; show full timestamp on hover |
| 7 | `datetime` | Raw ISO string | Same as `date` | Auto-format via `formatDate(val, fieldDef.admin?.format, "datetime")`; full date on hover |
| 8 | `time` | Raw string | Same as `date` | Auto-format via `formatDate(val, fieldDef.admin?.format, "time")` |
| 9 | `select` | Plain label unless `badgeColors` or `admin.format.type === "badge"` | Uses different badge logic than `RenderCell` (`TonePill` vs `resolveBadgePresentation`) | Use option label always; honor `admin.format` badge tones consistently with `RenderCell` |
| 10 | `radio` | Same as `select` | Same badge discrepancy | Same as `select` |
| 11 | `number` | Raw `String(val)` (no thousands separators) | Ignores `fieldDef.admin.format` (`currency`, `percent`, `rating`, `compact`, `bytes`, `unit`, `decimal`) | Honor `fieldDef.admin.format` via `formatNumber` / `getRatingSpec` with `dy-tabular-nums` |
| 12 | `money` | Raw integer minor units (e.g., `9000` instead of `90.00`) | **Missing completely** in `DetailFieldRenderer` | Render with `formatMoney(value, fieldDef, doc)` and `dy-tabular-nums` (same as `RenderCell`) |
| 13 | `boolean` | Checkmark + `Yes`/`No` | Ignores `fieldDef.admin.format` custom labels/tones | Honor `getBooleanBadge(val, fieldDef.admin?.format)` when configured; clean pill/indicator otherwise |
| 14 | `multiSelect` | Badges with raw or option labels | Badge style differs from `RenderCell` | Render option labels with shared tone helper; horizontal layout |
| 15 | `relationship` | Link chip with avatar (works well) | In `generateDefaultDetailSchema`, `relationship` is inside `sidebarFieldTypes` and immediately excluded by `field.type !== "relationship"` | Single non-upload relationships go in sidebar rail; `hasMany` relationships stay in main column |
| 16 | `image` | Handled by `isMediaValue` + `DyrectedMedia` | Check aspect ratio & empty fallback | Stacked for galleries / hero images; compact thumbnail if placed in sidebar |
| 17 | `richText` | `dangerouslySetInnerHTML` on string or `val.html`, else `JSON.stringify` | Structured JSON/block rich text dumps raw JSON; stacked prose spacing needs audit | Stacked full-width reading measure (`dy-max-w-prose`); render empty placeholder cleanly |
| 18 | `json` | `<pre>` block with `JSON.stringify(val, null, 2)` | No copy button; ignores `admin.format` (`summary` vs `code`) | Stacked `<pre>` with optional copy action and `max-h-72` scroll container |
| 19 | `object` | Tiny `dy-text-xs` inline list with raw key names | Doesn't use nested sub-field labels from `fieldDef.fields` | Render nested horizontal definition list using sub-field `label`s and recursive `DetailFieldRenderer` |
| 20 | `array` | Bullet list joining strings with `" - "` | Ignores `fieldDef.fields` labels and types | In default schema, use `displayRepeat` when sub-fields exist; otherwise clean list |
| 21 | `blocks` | Mini-cards printing `String(itemVal)` with `dy-line-clamp-2` | Loses nested formatting (dates, money, media, richText) and truncates content | Render each block with its schema fields via `DetailFieldRenderer` instead of `String(itemVal)` |
| 22 | `join` | Pills using hardcoded `#/collections/...` hash URLs; `generateDefaultDetailSchema` uses `displayRepeat` table | Hardcoded hash URL breaks non-hash router setups; repeat table headers show raw `item.field` name instead of schema label | Use React Router `<Link to={...}>`; resolve column header labels from target collection schema |
| 23 | `row` | **Silently dropped** in `generateDefaultDetailSchema` (`if (!field.name) continue`) | Any field placed inside a `row()` disappears from the default detail page | Recursively flatten `field.fields` inside `generateDefaultDetailSchema` |

---

## 5. Additional bugs found during inspection

1. **`record-peek-drawer.tsx` ignores custom `schema.detail`:**
   Line 81 checks `Array.isArray(schema.detail.items)`, but `schema.detail` is `DetailItem[]` directly (not `{ items: [...] }`). Fix to `Array.isArray(schema.detail) ? schema.detail : generateDefaultDetailSchema(schema)`.
2. **`options.emptyText` is ignored:**
   `DisplayFieldOptions` defines `emptyText?: string`, but `DetailFieldRenderer` reads `(options as any)?.placeholder ?? "-"`. Support `options?.emptyText ?? (options as any)?.placeholder ?? "—"`.
3. **`options.tooltip` is never rendered:**
   `DisplayFieldOptions` defines `tooltip?: string`, but `DetailFieldRenderer` never renders a tooltip trigger beside the label.
4. **`DetailRepeatComponent` table headers use raw field keys:**
   When `item.options?.label` is omitted, `<th>` prints `item.field` verbatim instead of looking up the target field's `label` or humanizing it.
5. **`DetailFieldRenderer` mirrors props into state for inline edit:**
   `const [draftValue, setDraftValue] = useState(value)` initializes once; entering edit mode resets it inside `onClick`, which works today, but should stay clean and never trigger render-time updates.
6. **`DetailTabsComponent` does not guard tab reset:**
   If `tabs` changes across records or collections, `activeTab` can point to a removed tab label. Guard with a stable effect or derive `selectedTab` cleanly (already falls back to `tabs[0]`, and `isActive` check should use `selectedTab?.label`).
7. **Hardcoded hash links in `join` fallback:**
   `href="#/collections/..."` in `detail-field-renderer.tsx` should use `<Link to="/collections/...">`.
8. **Duplicate badge/format systems:**
   `DetailFieldRenderer` mixes `resolveBadgePresentation` with missing `RenderCell` helpers (`formatMoney`, `formatNumber`, `formatDate`, `formatText`, `getBooleanBadge`, `getOptionBadge`, `getLinkSpec`). Consolidating onto the shared `lib/format.ts` + `lib/money.ts` helpers guarantees a field looks the same in the table, board, history, and detail page.

---

## 6. Test plan (every field type)

Add unit tests in `packages/admin/src/components/detail/__tests__/detail.test.tsx` (and `packages/core/src/__tests__/detail.test.ts`) plus a visual verification pass in a real collection containing all field types:

- **Default schema generation (`packages/core`):**
  - Collection with all 23 `Field` types including `row()` containing nested fields.
  - Verify `row()` children are flattened and rendered.
  - Verify `sensitive` and `hidden` fields are excluded.
  - Verify metadata sidebar includes `select`, `radio`, `boolean`, `date`, `datetime`, single non-upload `relationship`, and system metadata (`id`, `createdAt`, `updatedAt`).
- **Field renderer parity (`packages/admin`):**
  - One test case per field type in the table in Section 4 (`text`, `textarea`, `email`, `url`, `icon`, `date`, `datetime`, `time`, `select`, `radio`, `number` with currency/percent/rating/compact, `money`, `boolean`, `multiSelect`, `relationship` single & hasMany, `image`, `richText`, `json`, `object`, `array`, `blocks`, `join`).
  - Verify empty values show `options.emptyText` or `—`, never raw `null`, `undefined`, or blank gaps.
  - Verify `options.tooltip` renders when provided.
  - Verify horizontal vs stacked classes for `layout: "horizontal"`, `"vertical"`, and `"auto"`.
- **Responsive check:**
  - Verify at `390px`, `768px`, and `1280px` that horizontal rows collapse cleanly on narrow screens with no horizontal overflow outside tables.
- **Peek drawer:**
  - Verify `RecordPeekDrawer` renders a custom `schema.detail` array instead of always falling back to the default schema.

---

## 7. Suggested implementation order

1. **Core schema & default generator (`packages/core`):**
   - Add `layout?: "horizontal" | "vertical" | "auto"` to `DisplayFieldOptions` and `DetailSectionOptions`.
   - Fix `generateDefaultDetailSchema` to flatten `row`, fix the `relationship` sidebar rule, and separate schema metadata from system metadata (`id`, `createdAt`, `updatedAt`).
   - Add core tests.
2. **Field renderer parity (`packages/admin/src/components/detail/detail-field-renderer.tsx`):**
   - Wire up `formatMoney`, `formatNumber`, `formatDate`, `formatText`, `getBooleanBadge`, `getOptionBadge`, `getLinkSpec`, `resolveAdminIcon`, `textarea` line breaks, recursive `object` labels, richer `blocks`, React Router `<Link>` for `join`, `emptyText`, and `tooltip`.
   - Add horizontal definition-list rendering mode with `auto` defaults.
3. **Page layout & visual polish:**
   - Update `detail-section.tsx`, `detail-header.tsx`, `detail-renderer.tsx`, `detail-repeat.tsx` (humanized/schema table headers), `detail-tabs.tsx`, and `record-peek-drawer.tsx` (`Array.isArray(schema.detail)` fix).
   - Move header-type `collection.actions` into `DetailHeader`.
   - Ensure consistent surfaces with the rest of the admin (no patchwork cards, no extra motion).
4. **Verification:**
   - Run targeted vitest suites for `core` and `admin`.
   - Test a single collection containing all field types at `390`, `768`, and `1280`.
   - Run `unslop-anything` review and share findings with the user before making extra fixes.
   - Run `humanizer` on any new/changed UI copy.

---

## 8. Decisions (2026-12-26)

Decided by the product owner:
1. ID, Created and Updated go in the right-hand rail by default, and the ID leaves the header subtitle.
2. Short scalar fields in the main column use horizontal rows (label left, value right, hairline dividers). Long fields stay stacked.
3. Header-type `collection.actions` move into the page header next to Preview and Edit, and collapse into a menu on phones.

Status: paused for spec edits. Implementation has not started.

## 8a. Original questions (answered above)

1. **System metadata in the default sidebar:** Should `ID`, `Created`, and `Updated` appear in the right-hand rail by default on every collection detail page (like Craft CMS), with ID removed from the page header subtitle?
2. **Horizontal rows on the main column:** Should short scalar fields in the main column use horizontal rows (`Label` left, `Value` right with subtle dividers) by default, or only in the sidebar rail while keeping main-column fields stacked in a 2-column grid?
3. **Collection actions placement:** Should `type: "header"` actions move up into `DetailHeader` next to **Preview** and **Edit** (collapsing into a menu on phones)?
