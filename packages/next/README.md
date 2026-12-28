# @dyrected/next

`@dyrected/next` integrates Dyrected CMS with Next.js App Router (Next 13.4+). It provides the server route handler for self-hosted deployments, a `withDyrected` config wrapper so Webpack and Turbopack share a single React instance, optimized media components, and re-exports of `@dyrected/react` and `@dyrected/sdk`.

## Install

```bash
pnpm add @dyrected/next
```

`next` (>=13.4.0), `react` (>=18.0.0), and `react-dom` (>=18.0.0) are peer dependencies.

## Configure `next.config.ts`

Wrap your Next.js config with `withDyrected` from `@dyrected/next/config`. This transpiles the Dyrected packages, deduplicates `react` and `react-dom`, and stubs Node-only logging modules for browser bundles in both Webpack and Turbopack:

```ts
import type { NextConfig } from "next";
import { withDyrected } from "@dyrected/next/config";

const nextConfig: NextConfig = {};

export default withDyrected(nextConfig);
```

## Self-hosting the API route

If you are running Dyrected inside your Next.js app (rather than on Dyrected Cloud), mount `dyrectedNextHandler` from `@dyrected/next/server` in a catch-all App Router route:

```ts
// app/dyrected/[...route]/route.ts
import { dyrectedNextHandler } from "@dyrected/next/server";
import config from "../../../dyrected.config";

export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  dyrectedNextHandler(config);
```

The handler lazily initializes Dyrected and mounts it at `/dyrected`. Pass `{ basePath: "/cms" }` as the second argument if you use a different route prefix. Always import route handlers from `@dyrected/next/server` so Next.js keeps server routes free of client React exports.

## Subpath exports

| Subpath | Purpose |
| --- | --- |
| `@dyrected/next` | `DyrectedImage`, `DyrectedMedia`, and re-exports from `@dyrected/react` and `@dyrected/sdk` |
| `@dyrected/next/server` | `dyrectedNextHandler` and `getDyrectedClient` (server-only) |
| `@dyrected/next/handler` | Direct handler entrypoint |
| `@dyrected/next/config` | `withDyrected` wrapper for `next.config.ts` / `next.config.mjs` |
| `@dyrected/next/admin` | Admin UI integration for Next.js |
| `@dyrected/next/render` | Lightweight rendering entrypoint |
| `@dyrected/next/styles` | Compiled admin stylesheet |

## Links

- Documentation: https://docs.dyrected.com/docs/guides/nextjs/overview
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
