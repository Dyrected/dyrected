# @dyrected/storage-s3

`@dyrected/storage-s3` is the AWS S3 (and S3-compatible) storage adapter for self-hosted Dyrected CMS apps. If you deploy to Dyrected Cloud, media storage is managed for you and you do not need this package.

It uses `@aws-sdk/client-s3` and `@aws-sdk/lib-storage` to upload and delete files, and supports custom `endpoint`, `forcePathStyle`, and CDN `baseUrl` options for providers such as Cloudflare R2, MinIO, or DigitalOcean Spaces.

## Install

```bash
pnpm add @dyrected/storage-s3
```

## Configure

Pass `s3Storage` to `defineConfig` in `dyrected.config.ts`:

```ts
import { defineConfig } from "@dyrected/core";
import { s3Storage } from "@dyrected/storage-s3";

export default defineConfig({
  storage: s3Storage({
    bucket: process.env.S3_BUCKET!,
    region: process.env.S3_REGION!,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
    },
    baseUrl: process.env.S3_PUBLIC_URL,
  }),
  collections: [],
  globals: [],
});
```

Without `baseUrl`, URLs default to `https://<bucket>.s3.<region>.amazonaws.com/<filename>`.

## Options

| Option | Type | Required | Description |
| --- | --- | --- | --- |
| `bucket` | `string` | Yes | S3 bucket name |
| `region` | `string` | Yes | AWS region (for example `"us-east-1"` or `"auto"` on R2) |
| `credentials` | `{ accessKeyId: string; secretAccessKey: string }` | Yes | Access key credentials |
| `endpoint` | `string` | No | Custom endpoint URL for S3-compatible services |
| `forcePathStyle` | `boolean` | No | Use path-style URLs (needed for MinIO and some S3-compatible hosts) |
| `baseUrl` | `string` | No | Public domain or CDN prefix prepended to stored keys |

## Links

- Documentation: https://docs.dyrected.com/docs/model-content/media/storage-adapters
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
