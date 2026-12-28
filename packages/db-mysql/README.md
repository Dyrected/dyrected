# @dyrected/db-mysql

`@dyrected/db-mysql` is the MySQL database adapter for self-hosted Dyrected CMS apps. If you deploy to Dyrected Cloud, your database is managed for you and you do not need this package.

It uses `mysql2/promise` with connection pooling, stores collection documents in JSON columns with automatically promoted columns for `unique`, `promoted`, and indexed fields, and supports transactions, aggregations, and duplicate-key error mapping.

## Install

```bash
pnpm add @dyrected/db-mysql
```

## Configure

Pass `mysqlAdapter` to `defineConfig` in `dyrected.config.ts` with either a connection URL or individual connection fields:

```ts
import { defineConfig } from "@dyrected/core";
import { mysqlAdapter } from "@dyrected/db-mysql";

export default defineConfig({
  db: mysqlAdapter({
    url: process.env.DATABASE_URL!,
  }),
  collections: [],
  globals: [],
});
```

On first connection, the adapter creates the database if it does not exist (when privileges allow), creates `dyrected_internal` for globals, and retries transient connection errors.

If you see `EADDRNOTAVAIL` when connecting to `localhost`, switch the host to `127.0.0.1` so Node does not resolve `localhost` to IPv6 when MySQL is listening only on IPv4.

## Options

| Option | Type | Required | Description |
| --- | --- | --- | --- |
| `url` | `string` | No | Full MySQL connection URL (`mysql://user:pass@host:3306/dbname`) |
| `host` | `string` | No | Database host (defaults to `"localhost"`) |
| `port` | `number` | No | Database port (defaults to `3306`) |
| `user` | `string` | No | Database user |
| `password` | `string` | No | Database password |
| `database` | `string` | No | Database name |
| `poolOptions` | `Record<string, any>` | No | Extra options passed directly to `mysql2`'s `createPool` |

## Cleanup

Call `closeAllMysqlClients()` in tests or graceful shutdown scripts when you need to close cached pools explicitly.

## Links

- Documentation: https://docs.dyrected.com/docs/deployment-and-operations/infrastructure/database/mysql
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
