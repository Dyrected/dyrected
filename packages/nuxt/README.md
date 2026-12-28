# @dyrected/nuxt

`@dyrected/nuxt` is the Nuxt 3 and Nuxt 4 module for Dyrected CMS. It registers the Dyrected API route (when self-hosting), configures `@nuxt/image` for `<DyrectedImage>`, auto-imports components and composables, injects the admin stylesheet, and deduplicates React so the embedded admin dashboard runs cleanly inside Vite and Nitro.

## Install

```bash
pnpm add @dyrected/nuxt
```

`nuxt` (^3.0.0 || ^4.0.0) and `vue` (^3.0.0) are peer dependencies.

## Configure `nuxt.config.ts`

Add `@dyrected/nuxt` to `modules`. On Dyrected Cloud, set `apiBase` to your Cloud project URL (or provide `NUXT_PUBLIC_DYRECTED_URL` and `NUXT_PUBLIC_DYRECTED_API_KEY`). For self-hosting inside Nuxt, leave `apiBase` as `"/dyrected"` and keep your `dyrected.config.ts` at the project root:

```ts
export default defineNuxtConfig({
  modules: ["@dyrected/nuxt"],
  dyrected: {
    apiBase: "/dyrected",
    apiKey: process.env.NUXT_PUBLIC_DYRECTED_API_KEY,
  },
});
```

When `apiBase` starts with `/`, the module mounts a Nitro handler at `${apiBase}/**` and auto-detects `dyrected.config.ts` (or `.js` / `.mjs`). Set `configPath` if your config lives elsewhere, `runTasks: true` to run scheduled `tasks` on a long-lived Node server, or `silent: true` to hide the startup URLs in dev mode.

## Auto-imported composables

- `useDyrected()` / `useDyrectedClient()`
- `useDyrectedCollection(slug, options)`
- `useDyrectedDoc(slug, id, options)`
- `useDyrectedGlobal(slug, options)`
- `useDyrectedAuth()`
- `useLivePreview`, `useDyPath`, `useDyPathHelper`, `provideDyPath`, `getPreviewToken`

Example fetching a collection with SSR support:

```vue
<script setup lang="ts">
const { data: posts } = await useDyrectedCollection("posts", {
  initialData: [{ title: "Welcome to Dyrected" }],
});
</script>
```

## Auto-registered components

- `<DyrectedAdmin>` for mounting the admin dashboard (typically in a client-only page)
- `<DyrectedImage>` backed by `@nuxt/image` (`<NuxtImg>`)
- `<DyrectedMedia>` for upload and external media fields
- `<DyrectedBlocks>` for rendering `blocks` arrays with live preview path scoping
- `<DyrectedRichText>`, `<DyrectedIcon>`, and `<DyrectedLink>`

Custom admin components placed under `components/dyrected/<registry>/<key>.vue` are discovered and registered automatically, and admin components exported by plugins listed in your config are registered as well.

## Links

- Documentation: https://docs.dyrected.com/docs/guides/nuxt/overview
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
