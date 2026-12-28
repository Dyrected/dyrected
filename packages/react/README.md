# @dyrected/react

`@dyrected/react` provides React hooks, context providers, and rendering components for Dyrected CMS. Use it to fetch and render content, wire up live preview with click-to-edit paths, or embed the admin dashboard and custom admin components inside any React 18+ app.

## Install

```bash
pnpm add @dyrected/react @dyrected/sdk
```

React 18 or 19 (`react` and `react-dom`) are required peer dependencies.

## Provide the client

Wrap your app root with `DyrectedProvider` so any descendant component can access the configured client:

```tsx
import { DyrectedProvider } from "@dyrected/react";

export function App({ children }: { children: React.ReactNode }) {
  return (
    <DyrectedProvider
      baseUrl="https://your-project.dyrected.cloud"
      apiKey="your-api-key"
    >
      {children}
    </DyrectedProvider>
  );
}
```

Inside components, call `useDyrected()` to access the SDK client.

## Render content and enable live preview

Use the included rendering components for CMS fields and blocks:

- `DyrectedImage` and `DyrectedMedia` render upload and image fields
- `DyrectedRichText` renders HTML from `richText` fields
- `DyrectedIcon` renders Lucide icons from `icon` fields
- `DyrectedLink` renders `url` fields as links
- `Blocks` renders `blocks` arrays and scopes `data-dy-path` attributes for live preview click-to-edit

For real-time editing in the live preview pane, pass your initial document into `useLivePreview` and wrap your layout with `DyPathProvider` (using `useDyPath` / `useDyPathHelper`).

## Embed the admin UI

Import `<DyrectedAdmin />` from `@dyrected/react/admin` when you want to mount the dashboard inside a React app:

```tsx
import "@dyrected/admin/styles";
import { DyrectedAdmin } from "@dyrected/react/admin";

export function AdminRoute() {
  return (
    <DyrectedAdmin
      baseUrl="https://your-project.dyrected.cloud"
      apiKey="your-api-key"
    />
  );
}
```

## Subpath exports

| Subpath | Purpose |
| --- | --- |
| `@dyrected/react` | Providers, hooks, rendering components, and re-exported admin/SDK helpers for custom components |
| `@dyrected/react/render` | Lightweight rendering entrypoint |
| `@dyrected/react/admin` | `<DyrectedAdmin />` and admin component types |

Custom admin UI helpers such as `defineAdminComponents`, `useDocumentForm`, `useCollectionView`, `usePageMeta`, and dashboard UI primitives (`Button`, `Input`, `Card`, `RichTextEditor`, and more) are also re-exported from `@dyrected/react` for convenience.

## Links

- Documentation: https://docs.dyrected.com/docs/guides/react/overview
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
