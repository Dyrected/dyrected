# Modelling content

## Page, collection or global

| The content | Use |
| --- | --- |
| A page with an address, including the home page | An entry in a `pages` collection |
| A section whose order or presence may change | A block in one blocks field on the page |
| Things there are many of (posts, team, products) | A collection |
| One shared value (navigation, footer, contact details) | A global |

Don't make a routed page a global, even if there is only one today. The first request for a second page then means moving stored content.

## Choose a field by what the editor does

| The editor wants to | Use | Common mistake |
| --- | --- | --- |
| Write body copy on a page, even if it's plain today | `defineRichTextField` (stores an HTML string) | textarea, which can't take a link or a list later |
| Write a short plain blurb: card text, search description | `defineTextareaField` | rich text where the design can't show formatting |
| Write a single line: heading, name, button wording | `defineTextField` | textarea |
| Enter an email address | `defineEmailField` | `defineTextField`, which skips email validation and keyboard hints |
| Change a picture | `defineImageField` with `relationTo` an upload collection | a URL string |
| Pick an icon (menu items, feature cards, categories) | `defineIconField` (searchable Lucide picker, stores PascalCase names like `"Rocket"`) | `defineTextField`, which gives no picker |
| Pick a color (accent, swatch, badge background) | `defineColorField` (swatch picker + hex input, stores `#RRGGBB`) | `defineTextField` or `defineTextareaField` |
| Change a button or link | `defineUrlField` | a second "label" field |
| Store a price or amount with currency | `defineMoneyField` (stores minor units like cents/kobo) | formatted text or a bare float `number` |
| Enter a numeric count, rating, or limit | `defineNumberField` | `defineTextField` |
| Toggle a flag on or off | `defineBooleanField` | `"yes"`/`"no"` select or text |
| Pick a date, timestamp, or time of day | `defineDateField`, `defineDateTimeField`, or `defineTimeField` | `defineTextField` (loses picker and chronological sorting) |
| Pick one of a few layouts or statuses | `defineSelectField` or `defineRadioField` | free text |
| Pick several tags or categories | `defineMultiSelectField` | comma-separated text |
| Link to another collection's entries | `defineRelationshipField` | storing a manual slug/ID string |
| Show entries pointing back at this document | `defineJoinField` | duplicating an array of IDs |
| Arrange fields side by side in the form | `defineRowField` | nesting an unnecessary `object` |
| Store structured or opaque config data | `defineJsonField` | stringified JSON in a textarea |
| Build or reorder a page | `defineBlocksField` | one field per section |
| Change something site-wide | a global | the same field on each page |
| Colour words in a heading | a marker such as `Baked [this morning]` | a second field repeating the words |

For the marker, explain it in the field's `admin.description` and split on it when rendering:

```tsx
heading.split(/\[(.+?)\]/).map((part, i) => (i % 2 ? <em key={i}>{part}</em> : part))
```

## Links

A URL field's value is a string or an object:

```ts
{ type: "custom" | "internal", url?: string, label?: string, relationTo?: string, value?: string,
  newTab?: boolean, noFollow?: boolean }
```

The editor ticks `newTab` and `noFollow`; your markup applies them (`target="_blank"`, and `rel="noopener"` or `rel="nofollow"`). Reading an internal link with `depth` 1 or more also rebuilds `url` and adds the target as `doc`, when the reader can see it.

The admin edits the label and the address together. Handle both shapes where you render it:

```ts
const link = (v?: string | { url?: string; label?: string }) =>
  typeof v === "string" ? { url: v, label: "" } : { url: v?.url ?? "", label: v?.label ?? "" };
```

Seed it as an object: `{ type: "custom", url: "https://…", label: "Order now" }`.

## Table rows and sorting

Table views show up to three row actions as links under each title; delete and other `destructive` actions stay in the `⋯` menu. `actionOrder` decides which three. Don't build a custom column for this.

Editors sort by clicking a column heading, and the choice is saved to their account. `sort` on the view is the starting order. An admin sets the order for everyone with **Fields → Save for Everyone**.

## Long lists in the editor

Arrays and blocks with more than three rows open closed, with **Expand all** / **Collapse all** beside the name. A closed array row is titled by `admin.useAsTitle`, then `title`/`label`/`name`, then its first filled text field. There is no setting to change this.

## Duplicating

The admin's **Duplicate** asks for the title and any `unique` value. Set `admin.onDuplicate` on a field to `"auto"` (Dyrected writes one, e.g. `home-copy`), `"clear"`, `"keep"` or `"ask"`. Don't add a custom action or hook for this. Only text, textarea, email, URL and number fields can be asked for; `dyrected doctor` flags settings that can't work.

## Every field

Give every field a `label`. Use the matching `define<Type>Field` helper. Set `admin.useAsTitle` to the field a person would recognise, and add a `description` only where the input isn't obvious.

## Relationships and depth

`defineRelationshipField` stores the reference. `defineJoinField` is a virtual reverse lookup and stores nothing. Reads populate one level by default; pass `depth` only when the page needs more, and use `depth: 0` for IDs.

The field types in this version:

<!-- GENERATED:FIELD_TYPES:START -->
`text`, `textarea`, `richText`, `number`, `money`, `boolean`, `date`, `datetime`, `time`, `select`, `multiSelect`, `radio`, `relationship`, `array`, `object`, `json`, `blocks`, `image`, `email`, `url`, `icon`, `color`, `join`, `row`
<!-- GENERATED:FIELD_TYPES:END -->

## Seeding

`initialData` seeds a collection (matched by `initialDataKey`, such as `slug`) or a global that has nothing stored. After that the stored content wins. Changing the value in code does not change the live site, so tell the owner that edits happen in the admin. `npx dyrected content diff` lists where the two differ, and `content import` applies new copy on purpose. It overwrites what editors wrote, so show the list and ask first.

Seed only text and images that are already on the site.

## Renaming a field

`renameTo` holds the **old** name, despite how it reads:

```ts
defineTextField({ name: "customerName", label: "Customer name", renameTo: "author" })
```

When `customerName` is empty, the value is read from `author`. Know the limits before you promise anything:

- Stored records keep the old key until each one is saved again. Until then, filtering and sorting by the new name give wrong results.
- It does not reach fields inside blocks. Don't rename a field inside a block without agreeing a migration first.
- Records in the trash keep the old key too, so leave `renameTo` in place.

Update `useAsTitle`, `defaultColumns`, the frontend and anything else that reads the old name. Back up before touching live data, and ask.

Don't rename collection, global or block slugs that have content: the rows stay under the old slug.

## Date values

A `date` field is saved at noon UTC on the picked day, `2026-12-26T12:00:00.000Z`, so a site formats it with no time zone option (New Zealand and further east need `timeZone: 'UTC'`). Write the same shape from code. To find one day, query a range: `{ gte: '2026-12-26', lte: '2026-12-26T23:59:59.999Z' }`. A `datetime` field is an exact moment.
