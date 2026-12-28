# @dyrected/core

`@dyrected/core` is the schema definition library and Hono-based headless CMS engine behind Dyrected. You use it to define collections, globals, fields, blocks, workflows, and access rules in TypeScript. When self-hosting, it also provides the HTTP server factory that powers the REST API, auth, media, and preview endpoints.

## Install

```bash
pnpm add @dyrected/core
```

## Define your schema

Create a `dyrected.config.ts` file at the root of your project using `defineConfig`, `defineCollection`, and the typed field helpers. TypeScript infers document shapes directly from your `fields` arrays, so you do not need to write separate interfaces for hooks or access rules:

```ts
import {
  defineCollection,
  defineConfig,
  defineGlobal,
  defineRichTextField,
  defineSelectField,
  defineTextField,
} from "@dyrected/core";

export const Posts = defineCollection({
  slug: "posts",
  fields: [
    defineTextField({ name: "title", required: true }),
    defineSelectField({
      name: "status",
      options: ["draft", "published"],
      required: true,
    }),
    defineRichTextField({ name: "content" }),
  ],
});

export const Settings = defineGlobal({
  slug: "site-settings",
  fields: [
    defineTextField({ name: "siteName", required: true }),
  ],
});

export default defineConfig({
  collections: [Posts],
  globals: [Settings],
});
```

Exporting `Posts` and `Settings` alongside the default export lets you pass their types into `@dyrected/sdk` with `InferSchema`.

On Dyrected Cloud, run `npx dyrected deploy` to push this configuration. If you plan to add application-user auth collections (`auth: true`) on Cloud, define an explicit `__admins` collection first so Cloud does not promote your first auth collection into the dashboard account collection.

## Self-hosting the server

When running Dyrected inside your own backend instead of on Dyrected Cloud, import `createDyrectedApp` from `@dyrected/core/server` and attach a database adapter such as `@dyrected/db-postgres` or `@dyrected/db-sqlite`:

```ts
import { createDyrectedApp } from "@dyrected/core/server";
import config from "./dyrected.config";

export const app = createDyrectedApp(config);
```

Mount `app.fetch` on your Hono, Node.js, Next.js, Nuxt, or edge runtime handler.

## Subpath exports

| Subpath | Contents |
| --- | --- |
| `@dyrected/core` | `defineConfig`, `defineCollection`, `defineGlobal`, `defineBlock`, `defineField`, typed `define*Field` helpers, `when`, `interpolateTemplate`, and TypeScript types |
| `@dyrected/core/server` | `createDyrectedApp`, controllers, routers, auth helpers, email/AI/RAG services, observability, and the server client |
| `@dyrected/core/jexl` | JEXL expression helpers used in filters, conditions, and access rules |
| `@dyrected/core/runtime` | Runtime helpers for executing function references |
| `@dyrected/core/plugins` | Runtime helpers for authoring and loading plugins |
| `@dyrected/core/conformance` | Conformance suite for verifying custom database and storage adapters |
| `@dyrected/core/testing` | Testing helpers |

## Links

- Documentation: https://docs.dyrected.com/docs/start-here/installation
- Server API: https://docs.dyrected.com/docs/deliver-content/server-api
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
