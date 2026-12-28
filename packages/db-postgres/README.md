# @dyrected/db-postgres

`@dyrected/db-postgres` is the PostgreSQL database adapter for self-hosted Dyrected CMS apps. If you deploy to Dyrected Cloud, your database is managed for you and you do not need this package.

It uses the `postgres` driver (`JSONB` documents with automatically promoted columns for `unique`, `promoted`, and indexed fields), creates tables and indexes on sync, and supports transactions, aggregations, and duplicate-key error mapping.

## Install

```bash
pnpm add @dyrected/db-postgres
```

## Configure

Pass `postgresAdapter` to `defineConfig` in `dyrected.config.ts` with a PostgreSQL connection URL:

```ts
import { defineConfig } from "@dyrected/core";
import { postgresAdapter } from "@dyrected/db-postgres";

export default defineConfig({
  db: postgresAdapter({
    url: process.env.DATABASE_URL!,
  }),
  collections: [],
  globals: [],
});
```

On first connection, the adapter creates `dyrected_internal` (used for globals) and attempts to create the target database if it does not exist yet and your database user has `CREATEDB` privileges. Connection pools are cached across hot reloads in development.

## Options

| Option | Type | Required | Description |
| --- | --- | --- | --- |
| `url` | `string` | Yes | PostgreSQL connection string (for example `postgres://user:pass@localhost:5432/mydb`) |

## Cleanup

Call `closeAllPostgresClients()` in tests or graceful shutdown scripts when you need to close cached connection pools explicitly.

## Links

- Documentation: https://docs.dyrected.com/docs/deployment-and-operations/infrastructure/database/postgres
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
