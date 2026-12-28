# @dyrected/storage-cloudinary

`@dyrected/storage-cloudinary` is the Cloudinary storage adapter for self-hosted Dyrected CMS apps. If you deploy to Dyrected Cloud, media storage is managed for you and you do not need this package.

It streams uploads directly to Cloudinary with `resource_type: "auto"`, records image dimensions and aspect ratio, generates transformed delivery URLs (resize, crop, focal point, format, quality, blur, rotate, DPR), and checks `image`, `video`, and `raw` buckets when deleting files so assets are not orphaned.

## Install

```bash
pnpm add @dyrected/storage-cloudinary
```

## Configure

Pass `cloudinaryStorage` to `defineConfig` in `dyrected.config.ts`:

```ts
import { defineConfig } from "@dyrected/core";
import { cloudinaryStorage } from "@dyrected/storage-cloudinary";

export default defineConfig({
  storage: cloudinaryStorage({
    cloudName: process.env.CLOUDINARY_CLOUD_NAME!,
    apiKey: process.env.CLOUDINARY_API_KEY!,
    apiSecret: process.env.CLOUDINARY_API_SECRET!,
    folder: "dyrected",
  }),
  collections: [],
  globals: [],
});
```

## Options

| Option | Type | Required | Description |
| --- | --- | --- | --- |
| `cloudName` | `string` | Yes | Cloudinary cloud name |
| `apiKey` | `string` | Yes | Cloudinary API key |
| `apiSecret` | `string` | Yes | Cloudinary API secret |
| `folder` | `string` | No | Optional base folder for uploaded assets |

When a filename does not already end with a unique timestamp suffix, the adapter appends one automatically to avoid overwriting existing assets.

## Links

- Documentation: https://docs.dyrected.com/docs/model-content/media/storage-adapters
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
