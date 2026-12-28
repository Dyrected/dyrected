# @dyrected/db-mongodb

`@dyrected/db-mongodb` is the MongoDB database adapter for self-hosted Dyrected CMS apps. If you deploy to Dyrected Cloud, your database is managed for you and you do not need this package.

It uses the official `mongodb` driver, maps Dyrected document IDs to string `_id` values, stores globals in `dyrected_globals`, syncs single-field and composite indexes, and supports transactions and aggregations.

## Install

```bash
pnpm add @dyrected/db-mongodb
```

## Configure

Pass `mongodbAdapter` to `defineConfig` in `dyrected.config.ts`:

```ts
import { defineConfig } from "@dyrected/core";
import { mongodbAdapter } from "@dyrected/db-mongodb";

export default defineConfig({
  db: mongodbAdapter({
    url: process.env.MONGODB_URL!,
    dbName: process.env.MONGODB_DB_NAME || "dyrected",
  }),
  collections: [],
  globals: [],
});
```

Each collection is stored as `collection_<slug>`. Unique fields and composite `indexes` declared on your collections are created automatically during `sync()`.

## Options

| Option | Type | Required | Description |
| --- | --- | --- | --- |
| `url` | `string` | Yes | MongoDB connection string |
| `dbName` | `string` | Yes | Target database name |

## Links

- Documentation: https://docs.dyrected.com/docs/deployment-and-operations/infrastructure/database/mongodb
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
