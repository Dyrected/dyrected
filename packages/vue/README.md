# @dyrected/vue

`@dyrected/vue` provides Vue 3 components, composables, and a React-in-Vue bridge for Dyrected CMS. Use it to render CMS content, connect live preview, build custom admin components in Vue, or mount the Dyrected admin dashboard inside a Vue 3 app.

If you are using Nuxt 3 or 4, install `@dyrected/nuxt` instead; it wraps this package with auto-imports, image optimization, and server route integration.

## Install

```bash
pnpm add @dyrected/vue @dyrected/sdk
```

`vue` (^3.0.0), `react` (>=18.0.0), and `react-dom` (>=18.0.0) are peer dependencies because the embedded admin UI runs React inside a Vue mount point.

## Render content

`@dyrected/vue` exports components for common Dyrected field types:

- `DyrectedImage` and `DyrectedMedia` for upload and image fields
- `DyrectedRichText` for `richText` HTML
- `DyrectedIcon` for `icon` fields
- `DyrectedLink` for `url` fields
- `Blocks` for rendering `blocks` arrays with live preview path scoping
- `DyPathScope` for scoping `data-dy-path` click-to-edit paths

Here is a minimal example rendering rich text and a media asset inside a Vue component:

```vue
<script setup lang="ts">
import { DyrectedImage, DyrectedRichText } from "@dyrected/vue";

defineProps<{
  post: {
    cover?: { url: string; alt?: string };
    content?: string;
  };
}>();
</script>

<template>
  <article>
    <DyrectedImage v-if="post.cover" :src="post.cover" />
    <DyrectedRichText v-if="post.content" :content="post.content" />
  </article>
</template>
```

## Composables and admin UI

Use the composables exported from `@dyrected/vue` to fetch data, handle auth, and wire up live preview or custom admin screens:

- Data and auth: `useDyrected`, `useDyrectedAuth`, `useLivePreview`, `useDyPath`
- Admin and media: `useAdminSchemas`, `useMediaLibrary`, `useMediaUpload`, `useMediaURL`, `useAddMediaFromUrl`, `useTrash`, `useAdminTheme`
- Custom admin components: `useDyrectedForm`, `useField`, `useDocumentForm`, `useCollectionView`, `usePageMeta`, `usePageRoute`, `useAdminNavigate`, `useAdminNotify`, `useAccess`, `defineAdminComponents`, `mergeAdminComponents`, and `defineCustomView`

Mount the admin dashboard with the `<DyrectedAdmin />` component. If you are mounting React components inside Vue, import the bridge helpers from `@dyrected/vue/bridge`.

## Links

- Documentation: https://docs.dyrected.com/docs/guides/vue/overview
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
