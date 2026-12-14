# In-Admin Schema Builder (backlog)

> **Status:** Not started. Split out of `admin-ui-multitenancy-gaps.md` on 2026-12-13 so that spec could close.

## What it is

A visual editor inside the admin where a non-technical tenant administrator can add fields and collections to their own workspace, without writing TypeScript or database JSON.

Today schemas come from `defineConfig` in code, or from an `onSchemaFetch` callback that returns a per-tenant schema fragment. Both need a developer.

## Why it is its own spec

It is a feature, not a gap in the multi-tenancy plumbing. It needs decisions the other admin work did not:

- Where tenant-authored schemas are stored, and how `onSchemaFetch` reads them back.
- How edits are validated and versioned, and how they interact with migrations (see `database-migrations-and-schema-evolution-spec.md`).
- Which field types and options a tenant may use, and how access rules are expressed for them (on Cloud, rules must be data, not functions).
- Preview, undo and rollback when a change breaks existing records.

## Related

- `plugin-form-builder-architecture.md` already describes a drag-and-drop schema editor for forms and is the closest starting point.
- `self-hosted-schema-evolution-and-migrations-spec.md` covers the schema-change safety side.
- The Sync schema action in the workspace switcher is how a tenant's edits would show up in the admin.
