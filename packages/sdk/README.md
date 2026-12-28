# @dyrected/sdk

`@dyrected/sdk` is the zero-dependency JavaScript and TypeScript client for Dyrected CMS. It uses native `fetch` and works in browsers, Node.js, and edge runtimes to talk to either Dyrected Cloud or a self-hosted `@dyrected/core` server.

## Install

```bash
pnpm add @dyrected/sdk
```

## Quick start

Create a client with `createClient`, passing your project's `baseUrl` and optional `apiKey`, then query a collection:

```ts
import { createClient } from "@dyrected/sdk";

const client = createClient({
  baseUrl: "https://your-project.dyrected.cloud",
  apiKey: "your-api-key",
});

const { docs: posts } = await client.collection("posts").find({
  where: { status: { equals: "published" } },
  sort: "-createdAt",
});
```

You can also pass `projectId` (for multi-project API keys), `tenantId` (for cross-tenant roles when `admin.multiTenant` is enabled), `defaultDepth` (defaults to `1`), custom `headers`, a custom `fetch` implementation, or an `onAuthError` handler for `401` responses.

## Type-safe queries

There are two ways to type `client.collection(...)` and `client.global(...)`:

1. **Generate types with the CLI**: run `npx dyrected generate:types`. The generated file augments `@dyrected/sdk`'s `Register` interface, so every `createClient()` call and React/Vue hook picks up your schema automatically.
2. **Infer directly from your config**: pass your exported collection and global constants through `InferSchema`:

```ts
import { createClient, type InferSchema } from "@dyrected/sdk";
import type { Posts, Settings } from "./dyrected.config";

type Schema = InferSchema<
  { posts: typeof Posts },
  { settings: typeof Settings }
>;

const client = createClient<Schema>({
  baseUrl: "https://your-project.dyrected.cloud",
  apiKey: "your-api-key",
});

const { docs } = await client.collection("posts").find();
const settings = await client.global("settings").get();
```

## Common operations

`client.collection(slug)` provides `find`, `findOne`, `create`, `update`, `delete`, `deleteMany`, `runAction`, `audit`, and `trash` helpers, plus `login`, `logout`, and `me` for auth collections. `client.global(slug)` provides `get` and `update`.

The client also includes media and folder methods (`listMedia`, `uploadMedia`, `replaceMedia`, `deleteMedia`, `listFolders`, `createFolder`, `updateFolder`, `deleteFolder`), workflow history (`workflowHistory`), preferences (`getPreference`, `setPreference`, `deletePreference`), navigation (`getNavigation`, `getNavigationBadges`), and live preview helpers (`createPreviewToken`, `getPreviewToken`, `resolveLivePreviewOrigin`, `createPreviewCompare`).

Use `client.setToken(token)` after login and `client.clearToken()` on logout. For custom `fetch` calls outside the SDK, `client.getAuthHeaders()` returns the active auth, API key, project, and tenant headers.

## Auto-seeding empty collections

When prototyping a frontend, pass `initialData` to `find` (or `findOne` / `global().get()`). If the collection is empty, Dyrected returns the seed data and persists it to the database:

```ts
const { docs: testimonials } = await client.collection("testimonials").find({
  initialData: [
    { name: "Samira Patel", quote: "Fast to wire up." },
    { name: "Jordan Lee", quote: "Clean TypeScript types." },
  ],
});
```

## Error handling

Failed requests throw `DyrectedError` with `statusCode`, a machine-readable `code` (such as `"UNIQUE"`, `"INVALID_WHERE"`, or `"ACCESS_DENIED"`), and field-level `errors` (`{ field?: string; message: string }[]`) you can map directly to form inputs.

## Links

- Documentation: https://docs.dyrected.com/docs/guides/sdk
- SDK query reference: https://docs.dyrected.com/docs/deliver-content/sdk-api/overview
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
