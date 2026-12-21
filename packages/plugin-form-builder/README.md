# @dyrected/plugin-form-builder

Form Builder, a plugin for [Dyrected](https://dyrected.com).

## Use it

```ts
// dyrected.config.ts
import { formBuilderPlugin } from "@dyrected/plugin-form-builder";

export default defineConfig({
  // ...
  plugins: [formBuilderPlugin({ requireApproval: true })],
});
```

It adds the `form-builder_entries` collection and a page to the admin.

Nuxt apps pick the admin page up from the config. In a Next.js or React app, add one line where you render the admin:

```tsx
import formBuilderAdmin from "@dyrected/plugin-form-builder/admin";

<AdminUI components={mergeAdminComponents(formBuilderAdmin, myComponents)} />
```

## Where things are

| Folder | What goes in it | May import |
|---|---|---|
| `src/shared/` | Options, types and logic both sides use. | Only `shared/`. No React, Vue or Node. |
| `src/server/` | The plugin itself (`definePlugin`), tasks, hooks, calls to other services. | `shared/`, `server/`, Node. No React. |
| `src/admin/` | The screens the admin shows. | `shared/`, `admin/`. No Node. |

`npm test` fails if a file breaks these rules, and says which line to fix.

## Develop

```bash
npm run build   # build dist/
npm test        # contract, layout and admin tests
```

Removing a plugin from `plugins` does not delete its data. Say so in your own docs, along with which collections the plugin creates.
