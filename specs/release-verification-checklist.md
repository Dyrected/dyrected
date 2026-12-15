# Release verification checklist

Tracks what is merged but **not yet published to npm**, and what still needs a manual check in the admin UI before the next release.

_Last updated: 2026-12-14_

## 1. npm publish state

| Package | Local version | npm version | Pending changesets |
|---|---|---|---|
| `@dyrected/core` | 2.26.0 | 2.26.0 | Yes |
| `@dyrected/admin` | 2.26.0 | 2.26.0 | Yes |
| `@dyrected/db-sqlite` | 2.26.0 | 2.26.0 | Yes |
| `@dyrected/db-postgres` | 2.26.0 | 2.26.0 | Yes |
| `@dyrected/db-mysql` | 2.26.0 | 2.26.0 | Yes |

Local and npm versions match, so nothing in the changesets below has been published. They are released by merging the "Version Packages" PR (#10), which publishes to npm automatically. To re-check:

```bash
ls .changeset/*.md | grep -v README
for p in core admin db-sqlite db-postgres db-mysql; do
  echo "$p local: $(node -e "console.log(require('./packages/$p/package.json').version)") npm: $(npm view @dyrected/$p version)"
done
```

### Pending changesets (merged to `main`, unpublished)

| Changeset | Packages | Bump | PR | Summary |
|---|---|---|---|---|
| `brand-colors-everywhere` | core, admin | minor | #23 | Brand colours apply across the admin; `--link` colour; `branding.linkColor`; `hsl()` accepted |
| `brand-sidebar-radius-density` | core, admin | minor | #23 | `branding.sidebar`, `radius`, `density`; branding diagnostics; brand tint on surfaces; colour helpers exported |
| `metric-hint-sheet-layout` | admin | patch | #23 | Metric description sheet polish on touch screens |
| `operational-view-fixes` | admin | patch | #26 | Kanban Unassigned drop saves; calendar title uses `useAsTitle`; calendar shortcuts; calendar loads every record |
| `admin-multi-tenancy` | core, admin | minor | #27 | `admin.multiTenant`: server stamps and guards the tenant on writes; admin hides the field, adds the tenant filter, bulk warning, Sync schema; fixes AI approve/reject for users with `allowedSites` |
| `populate-respects-read-access` | core | patch | #29 | Populated relationships follow the related collection's `access.read` and field read rules |
| `site-access-require-assignment` | core | minor | #30 | `projectAssignment.requireAssignment`: users with no site list are refused once a request names a site; the audit view checks `X-Site-Id` |
| `project-and-tenant-headers` | core, sdk, admin | minor | #39 | `X-Project-Id` (alias `X-Site-Id`) names the project, `X-Tenant-Id` names the tenant; SDK `projectId`/`tenantId`; the admin switcher picks the tenant |
| `project-id-alias` | core, sdk, admin, cli | minor | this PR | `projectId` accepted wherever `siteId` named a project: collection and global config, admin props, CLI flags |
| `ai-proposals-respect-tenant-access` | core, db-sqlite | patch | #31 | Approved AI proposals can no longer edit or delete another tenant's record; SQLite binds dates as ISO strings |
| `postgres-mysql-numbers-and-dates` | db-postgres, db-mysql | patch | #32 | Promoted `number` fields come back as numbers; MySQL `createdAt` and `updatedAt` come back as UTC |
| `trash-works-with-tenant-filters` | core | patch | #33 | The trash works for collections whose `access.delete` is a tenant filter; empty trash purges only the caller's entries |

Because of the minor bumps, the next version is **2.27.0**. The Cloud components docs (open PR #22) name 2.27 as the release that needs the function runtime; if #10 merges before #21 and #22, that number moves to 2.28.

### Open PRs that affect this release

- #21 (function runtime seam) and #22 (components URL): carry minor changesets and are not merged. Merge them before #10 to ship them in the same release.
- #28 (auth hardening): not reviewed against the merged populate fix (#29); expect overlap.

### Release steps

- [ ] All UI checks below pass
- [ ] Decide whether #21, #22 and #28 ship in this release
- [ ] Merge the "Version Packages" PR (#10) and review the generated changelog
- [ ] After publish, re-run the `npm view` check above and confirm all five packages show the new version

## 2. Automated coverage

These need no clicking. They are the safety net for the multi-tenancy work.

```bash
# Real-database end-to-end suite: SQLite always, plus any of these that are set.
TEST_POSTGRES_URL=... TEST_MYSQL_URL=... TEST_MONGODB_URL=... \
  pnpm --filter @dyrected/adapter-contract-tests exec vitest run adapters.test.ts
```

- **`packages/adapter-contract-tests/multi-tenant.e2e.ts`** drives the real app as two tenants, a superadmin, a user with no tenant and an anonymous caller. It covers list, filter, paging, get, aggregate, populate, create, update, move, delete, delete-many, the trash and AI proposal approval, and checks the database after every refused write.
- MongoDB trash tests skip on a standalone `mongod`, because moving a record to the trash needs a transaction (replica set).
- Last run, before #32 and #33 merged: 143 passed across SQLite, PostgreSQL, MySQL and MongoDB.

## 3. UI verification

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

### Admin multi-tenancy (`admin-multi-tenancy`)

The server rules are covered by the automated suite above. These are the parts only a browser can show (needs `admin.multiTenant` set and the field declared on the collection):

- [ ] The tenant field is hidden on create forms and read-only on edit for a normal user
- [ ] A cross-tenant role keeps the tenant field editable
- [ ] Cross-tenant roles get a tenant filter above tables, defaulting to the selected tenant, with an "All" option
- [ ] The tenant filter pill clears and the URL (`?tenant=all`) round-trips
- [ ] Bulk actions warn when the selection spans tenants or leaves the selected tenant
- [ ] The "Sync schema" button refetches the schema
- [ ] AI threads reload per site after switching tenant
- [ ] Site-specific collections show a site label in the sidebar
- [ ] A rejected create shows the server's 403 message in the form, not a blank error
- [ ] A rejected media upload leaves no orphan file in storage

### Trash with a tenant filter (`trash-works-with-tenant-filters`)

For a collection whose `access.delete` returns a tenant filter:

- [ ] Deleting a record puts it in the trash, and the Trash view lists it for the same tenant
- [ ] A different tenant's Trash view does not list it
- [ ] Restore works for the owning tenant and is refused for another
- [ ] "Empty trash" removes only the signed-in tenant's entries and the toast reports that count
- [ ] A cross-tenant role sees every tenant's trash
- [ ] A delete filter written with `contains` or `like` shows an empty trash (documented limitation)

### Site access (`site-access-require-assignment`)

With `projectAssignment: { requireAssignment: true, unrestrictedRoles: ["superadmin"] }`:

- [ ] A user with no site list is refused (403) once a request names a site; the admin shows a clear message
- [ ] A superadmin can still switch between sites
- [ ] A user with a site list can only reach those sites
- [ ] The audit view for a restricted user never lists another site's collections
- [ ] A single-site app (no site header) still loads for an unassigned user

## 4. Known gaps to keep in mind

- `email-template-editor.test.tsx` has 2 failing tests and `media-library-dialog.test.tsx` hangs. Both failed before this work.
- `event-calendar.tsx` has 2 `react-hooks/refs` lint errors that predate this work.
- The tenant guard covers writes only. Read, update and delete scoping stays with `access` rules. `initialData` seeding, `/seed`, delegated-provider members, globals and workflow `transition` are not covered by it.
- Unique fields are global across tenants, so two tenants cannot both use the same slug.
- The tenant filter is missing from the calendar and spreadsheet layouts.
- The trash matches a tenant filter against the stored snapshot with `equals`, `not_equals`, `in`, `not_in`, `gt`, `gte`, `lt`, `lte` and `exists`; `contains`, `like` and `starts_with` are refused.
- On Cloud, `X-Project-Id` names the project and `X-Tenant-Id` names the tenant, so they no longer share a header. Cloud still needs a per-project `admin.multiTenant` setting and a Cloud pass: see `dyrected-pro/specs/cloud-row-level-multi-tenancy-spec.md`. Not tested.
- Not covered by an integration test: `onSchemaFetch` on the audit view against a real database, and API-key binding (core has no API-key auth; Cloud binds a key to its site by lookup).
