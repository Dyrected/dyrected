# @dyrected/db-sqlite

`@dyrected/db-sqlite` is the SQLite database adapter for self-hosted Dyrected CMS apps, built on `better-sqlite3`. It is a good fit for local development, tests, and single-node deployments. If you deploy to Dyrected Cloud, your database is managed for you and you do not need this package.

Documents are stored as JSON in a single file (or `:memory:`) with automatically promoted columns for `unique`, `promoted`, and indexed fields, plus serialized transactions and aggregations.

## Install

```bash
pnpm add @dyrected/db-sqlite
```

## Configure

Pass `sqliteAdapter` to `defineConfig` in `dyrected.config.ts`:

```ts
import { defineConfig } from "@dyrected/core";
import { sqliteAdapter } from "@dyrected/db-sqlite";

export default defineConfig({
  db: sqliteAdapter({
    filename: process.env.DATABASE_PATH || "./dyrected.db",
  }),
  collections: [],
  globals: [],
});
```

Pass `":memory:"` as `filename` for ephemeral in-memory databases in automated tests. Globals are stored in the `dyrected_internal` table, and each collection is stored in `collection_<slug>` (with hyphens converted to underscores).

## Options

| Option | Type | Required | Description |
| --- | --- | --- | --- |
| `filename` | `string` | Yes | Path to the SQLite database file, or `":memory:"` |

## Links

- Documentation: https://docs.dyrected.com/docs/deployment-and-operations/infrastructure/database/sqlite
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
