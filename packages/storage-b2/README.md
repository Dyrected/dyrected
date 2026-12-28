# @dyrected/storage-b2

`@dyrected/storage-b2` is the Backblaze B2 storage adapter for self-hosted Dyrected CMS apps. If you deploy to Dyrected Cloud, media storage is managed for you and you do not need this package.

It uses the `backblaze-b2` SDK to upload and delete files and stores Backblaze upload metadata in `provider_metadata`.

## Install

```bash
pnpm add @dyrected/storage-b2
```

## Configure

Pass `b2Storage` to `defineConfig` in `dyrected.config.ts`:

```ts
import { defineConfig } from "@dyrected/core";
import { b2Storage } from "@dyrected/storage-b2";

export default defineConfig({
  storage: b2Storage({
    applicationKeyId: process.env.B2_APPLICATION_KEY_ID!,
    applicationKey: process.env.B2_APPLICATION_KEY!,
    bucketId: process.env.B2_BUCKET_ID!,
    bucketName: process.env.B2_BUCKET_NAME!,
    baseUrl: process.env.B2_PUBLIC_URL,
  }),
  collections: [],
  globals: [],
});
```

Without `baseUrl`, URLs default to `https://f000.backblazeb2.com/file/<bucketName>/<filename>`. Set `baseUrl` if you serve files through a different Backblaze cluster domain or a CDN such as Cloudflare.

## Options

| Option | Type | Required | Description |
| --- | --- | --- | --- |
| `applicationKeyId` | `string` | Yes | Backblaze B2 application key ID |
| `applicationKey` | `string` | Yes | Backblaze B2 application key |
| `bucketId` | `string` | Yes | Bucket ID from your Backblaze B2 console |
| `bucketName` | `string` | Yes | Bucket name used when building default file URLs |
| `baseUrl` | `string` | No | Custom public URL or CDN prefix |

## Links

- Documentation: https://docs.dyrected.com/docs/model-content/media/storage-adapters
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
