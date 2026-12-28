# @dyrected/admin

`@dyrected/admin` is the React admin dashboard for Dyrected CMS. Use it to embed the full editor UI inside a React app, mount it imperatively inside a non-React framework, or build custom fields, forms, view layouts, and admin pages with the same hooks and UI primitives the dashboard uses.

## Install

Install `@dyrected/admin` alongside its peer dependencies:

```bash
pnpm add @dyrected/admin @tanstack/react-query react react-dom react-router-dom
```

## Embed the admin UI

Import the stylesheet once at your app root, then render `<AdminUI />` pointed at your Dyrected API base URL. `<AdminUI />` uses a `HashRouter` internally so it does not conflict with your host app's router:

```tsx
import "@dyrected/admin/styles";
import { AdminUI } from "@dyrected/admin";

export function AdminPage() {
  return (
    <div style={{ height: "100vh" }}>
      <AdminUI
        baseUrl="https://your-project.dyrected.cloud"
        apiKey="your-api-key"
        isEmbedded
      />
    </div>
  );
}
```

Pass `onNavigate` if you want to mirror internal admin route changes to your host router. For standalone or iframe setups that should own their own memory history, use `<AdminStandalone />` instead.

If you are mounting the admin inside a non-React app (for example Vue, Svelte, or vanilla JS), call `renderAdminUI` with a DOM container and keep the returned cleanup function:

```ts
import "@dyrected/admin/styles";
import { renderAdminUI } from "@dyrected/admin";

const unmount = renderAdminUI(document.getElementById("admin")!, {
  baseUrl: "/dyrected",
});
```

## Custom components and plugin UI

When building custom fields, forms, view layouts, or admin pages, import from `@dyrected/admin/public` rather than the root entrypoint. That subpath exposes:

- Component registration helpers: `defineAdminComponents` and `mergeAdminComponents`
- Hooks: `useAdminClient`, `useAdminNavigate`, `useAdminNotify`, `useAccess`, `useAdminTheme`, `useDyrectedForm`, `useField`, `useDocumentForm`, `useCollectionView`, `useViewActions`, `useMediaLibrary`, `useMediaUpload`, `useTrash`, `usePageMeta`, and `usePageRoute`
- Form helpers: `DyrectedField`, `DyrectedFields`, `DyrectedDefaultForm`
- Config helpers re-exported from `@dyrected/core`: `definePage`, `defineCustomView`
- Dashboard UI primitives: `Button`, `Input`, `Textarea`, `Label`, `Switch`, `Badge`, `Card`, `Tabs`, `Select`, `RadioGroup`, `RichTextEditor`, and `InfoHint`

## Subpath exports

| Subpath | Purpose |
| --- | --- |
| `@dyrected/admin` | `<AdminUI />`, `<AdminStandalone />`, `renderAdminUI`, controllers, and core hooks |
| `@dyrected/admin/public` | Stable surface for custom admin components and plugins |
| `@dyrected/admin/styles` | Compiled Tailwind CSS scoped under `.dy-admin-ui` |

## Links

- Documentation: https://docs.dyrected.com/docs/editor-experience/embedding-the-admin
- Custom admin components: https://docs.dyrected.com/docs/editor-experience/custom-components/admin-components
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
