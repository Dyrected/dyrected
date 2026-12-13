# Release verification checklist

Tracks what is merged but **not yet published to npm**, and what still needs a manual check in the admin UI before the next release.

_Last updated: 2026-12-13_

## 1. npm publish state

| Package | Local version | npm version | Published? |
|---|---|---|---|
| `@dyrected/core` | 2.26.0 | 2.26.0 | Up to date, pending changesets below are unpublished |
| `@dyrected/admin` | 2.26.0 | 2.26.0 | Up to date, pending changesets below are unpublished |

Everything in `.changeset/` is unreleased. To re-check:

```bash
ls .changeset/*.md | grep -v README
for p in core admin; do
  echo "$p local: $(node -e "console.log(require('./packages/$p/package.json').version)") npm: $(npm view @dyrected/$p version)"
done
```

### Pending changesets (merged to `main`, unpublished)

| Changeset | Packages | Bump | Summary |
|---|---|---|---|
| `brand-colors-everywhere` | core, admin | minor | Brand colours apply across the admin; `--link` colour; `branding.linkColor`; `hsl()` accepted |
| `brand-sidebar-radius-density` | core, admin | minor | `branding.sidebar`, `radius`, `density`; branding diagnostics; brand tint on surfaces; colour helpers exported |
| `metric-hint-sheet-layout` | admin | patch | Metric description sheet polish on touch screens |
| `operational-view-fixes` | admin | patch | Kanban Unassigned drop saves; calendar title uses `useAsTitle`; calendar shortcuts; calendar loads every record |

### Pending on `feat/admin-multitenancy` (not merged, no changeset yet)

- [ ] Write the changeset (`@dyrected/core` minor, `@dyrected/admin` minor)
- [ ] Open the PR to `main` and merge it

### Release steps

- [ ] All UI checks below pass
- [ ] `pnpm changeset version` and review the generated changelog
- [ ] Publish, then re-run the `npm view` check above and confirm both packages show the new version

## 2. UI verification

Mark each item after checking it in a running admin. Nothing here has been clicked through in a browser yet.

### Branding (`brand-colors-everywhere`, `brand-sidebar-radius-density`)

- [ ] An install with **no** branding set looks exactly as before
- [ ] Setting `primaryColor` / `accentColor` recolours hover and selected backgrounds, secondary buttons, borders and muted panels
- [ ] `hsl(...)` values work for both colours
- [ ] Rich-text links are readable on the default theme (not neon green), in light and dark mode
- [ ] `branding.linkColor` overrides the link colour and still meets contrast
- [ ] `branding.sidebar`: `neutral`, `tinted` and `brand` each render; text stays readable on `brand`
- [ ] Active menu item keeps the primary colour; when primary equals accent it switches to the text colour
- [ ] `branding.radius`: `none` squares inputs, tables and the calendar; a custom CSS length works; the default is unchanged
- [ ] `branding.density`: `compact`, `comfortable` and `spacious` change table rows, sidebar items and cards
- [ ] Bad values (unreadable colour, unknown radius/density/sidebar) show a warning under **Needs attention**
- [ ] Sign-in, first-user and SSO screens use the brand colours
- [ ] Button labels and the active menu item pick white or near-black by contrast
- [ ] Selected cells in rich-text tables use the accent colour
- [ ] Shared-collection icon in the sidebar follows the accent
- [ ] Dashboard items do not link to Setup when Setup is switched off

### Metric description sheet (`metric-hint-sheet-layout`)

- [ ] On a phone-sized screen the sheet has side padding, a grab handle and an aligned close button
- [ ] Long content scrolls inside the sheet, with room for the iPhone home bar
- [ ] Breakdown notes sit under a "Breakdown" heading
- [ ] The info icon has a larger tap area; the desktop tooltip and popover use the same layout

### Operational views (`operational-view-fixes`)

**Kanban**
- [ ] Drag a card to **Unassigned**: the field clears and the change persists after reload
- [ ] Same drop when the field is **required**: the save is rejected, the card returns, and "Move failed" shows
- [ ] Keyboard card moves still work

**Calendar**
- [ ] Event panel title uses the collection's `admin.useAsTitle` field; falls back to the calendar title field, then `title`, then `name`
- [ ] Shortcuts `M`, `W`, `D`, `A`, `G`, `5` switch views while the calendar has focus
- [ ] Shortcuts are ignored while typing in a field and when Cmd, Ctrl or Alt is held
- [ ] A collection with more than 100 events in range shows all of them (nothing silently dropped)

**Table / Sheet**
- [ ] The Table / Sheet toggle in the page header switches layouts as `spreadsheet-view.mdx` describes

### Admin multi-tenancy (not merged yet)

Server guard (needs `admin.multiTenant` set, and the field declared on the collection):
- [ ] A normal user creating a record gets their own tenant stamped
- [ ] A normal user submitting a different tenant gets a 403, not an overwrite
- [ ] A cross-tenant role creating while a workspace is selected stamps that workspace
- [ ] A cross-tenant role with no workspace selected gets a 400 asking to choose one
- [ ] Changing the tenant on update is refused for normal users and allowed for cross-tenant roles
- [ ] A rejected media upload leaves no orphan file in storage
- [ ] AI proposals (create and update) obey the same rules
- [ ] A collection without the tenant field is unaffected

Admin UI:
- [ ] The tenant field is hidden on create forms and read-only on edit
- [ ] Cross-tenant roles get a workspace filter above tables, defaulting to the selected workspace, with an "All" option
- [ ] Bulk actions warn when the selection spans tenants or leaves the active workspace
- [ ] The "Sync schema" button refetches the schema
- [ ] AI threads reload per site after switching workspace
- [ ] Site-specific collections show a site label in the sidebar

## 3. Known gaps to keep in mind

- `email-template-editor.test.tsx` has 2 failing tests and `media-library-dialog.test.tsx` hangs. Both failed before this work.
- `event-calendar.tsx` has 2 `react-hooks/refs` lint errors that predate this work.
- The tenant guard covers writes only. Read, update and delete scoping stays with `access` rules. `initialData` seeding, `/seed`, trash restore, delegated-provider members, globals and workflow `transition` are not covered.
