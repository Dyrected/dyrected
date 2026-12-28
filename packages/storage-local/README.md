# @dyrected/storage-local

`@dyrected/storage-local` is the local filesystem storage adapter for self-hosted Dyrected CMS apps. It is intended for local development and single-server deployments with persistent disk storage. If you deploy to Dyrected Cloud or a stateless serverless host, use managed Cloud storage or a remote adapter such as `@dyrected/storage-s3`.

It writes uploaded files under `uploadDir`, blocks path traversal outside that directory, and exposes a `resolve` method for serving files with basic MIME type detection.

## Install

```bash
pnpm add @dyrected/storage-local
```

## Configure

Pass `localStorage` to `defineConfig` in `dyrected.config.ts`:

```ts
import { defineConfig } from "@dyrected/core";
import { localStorage } from "@dyrected/storage-local";

export default defineConfig({
  storage: localStorage({
    uploadDir: "./uploads",
    staticUrlPrefix: "/uploads",
  }),
  collections: [],
  globals: [],
});
```

The adapter creates `uploadDir` automatically on startup if it does not exist.

## Options

| Option | Type | Required | Description |
| --- | --- | --- | --- |
| `uploadDir` | `string` | Yes | Directory on disk where uploaded files are stored |
| `staticUrlPrefix` | `string` | Yes | URL prefix prepended to stored file paths (for example `"/uploads"`) |

## Links

- Documentation: https://docs.dyrected.com/docs/model-content/media/storage-adapters
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
