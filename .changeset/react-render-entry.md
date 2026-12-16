---
"@dyrected/react": minor
"@dyrected/next": minor
---

Make the display components safe to use in React Server Components, and let bundlers drop what a page doesn't use.

**Added: a render-only entry**

- `@dyrected/react/render` and `@dyrected/next/render` export only the components that turn content into markup: `DyrectedImage`, `DyrectedMedia`, `DyrectedIcon`, `DyrectedRichText` and `Blocks` (and their prop types). They load no hooks, providers, admin toolkit or server handler.
- Use them in Server Components, such as the Next.js App Router. The existing `@dyrected/react` and `@dyrected/next` entries are unchanged, so nothing breaks.

**Fixed: hooks and providers are marked as client modules**

- Every hook (`useLivePreview`, `useDyrected`, `useDyPath`, `useAdminSchemas`, `useMediaUpload`, `useMediaLibrary`, `useMediaURL`, `useAddMediaFromUrl`, `useTrash`), both providers, and `DyrectedAdmin` now start with `"use client"`. Before, importing anything from `@dyrected/react` in a Server Component failed with "`createContext` only works in Client Components". Importing the main entry from a Server Component now loads, as long as you only call hooks inside client components.

**Changed: `sideEffects`**

- `@dyrected/react` is marked `sideEffects: false`, and `@dyrected/next` marks only its stylesheet and config as side-effectful, so bundlers can drop whatever you import but don't use. `import "@dyrected/next/styles"` still works.
