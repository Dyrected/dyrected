# @dyrected/plugin-form-builder

Build forms in the [Dyrected](https://dyrected.com) admin, render them in React (Next.js) or Vue (Nuxt), and collect submissions with spam protection, file uploads, CSV export, and `@dyrected/plugin-notifications` support.

Works in both self-hosted apps and Dyrected Cloud.

## What you get

- Visual form builder in the admin with drag-to-reorder fields, live preview, and duplicate/delete actions.
- 8 field types: Text, Email, Phone, Date, Dropdown, Checkbox, File Upload, and Hidden.
- Spam protection with a honeypot check, optional server-verified Turnstile or reCAPTCHA, per-form and per-visitor rate limits, and idempotency keys to stop duplicate submits.
- Signed submission proxy so browser forms post to your app's own route handler, which signs and forwards the request to `/api/webhooks/form-builder/submit` without direct public write access.
- Submissions view in the admin with CSV export and formula-injection escaping.
- Standard `afterChange` hooks on `form-builder_submissions`, so `@dyrected/plugin-notifications` rules work out of the box.

## 1. Install

```bash
pnpm add @dyrected/plugin-form-builder
```

## 2. Add it to your config

Register `formBuilderPlugin` in `dyrected.config.ts`:

```ts
import { defineConfig } from "@dyrected/core";
import { formBuilderPlugin } from "@dyrected/plugin-form-builder";

export default defineConfig({
  collections: [],
  globals: [],
  plugins: [
    formBuilderPlugin({
      secretName: "FORM_BUILDER_SECRET",
      access: "user != null",
    }),
  ],
});
```

Set `FORM_BUILDER_SECRET` in your environment (or in Dyrected Cloud under Developer > Secrets).

## 3. Register the admin UI

Nuxt apps pick up the admin page automatically. In a Next.js or React app, pass the admin entry where you render `<AdminUI>`:

```tsx
import { AdminUI, mergeAdminComponents } from "@dyrected/admin";
import formBuilderAdmin from "@dyrected/plugin-form-builder/admin";

export function AdminPage() {
  return (
    <AdminUI
      baseUrl="/dyrected"
      components={mergeAdminComponents(formBuilderAdmin, {})}
    />
  );
}
```

## 4. Expose the signed submission proxy

Add a server route in your frontend app using `createFormSubmitHandler` from `@dyrected/plugin-form-builder/proxy` so the browser never sees the webhook secret. This works directly in Next.js App Router (`app/api/forms/submit/route.ts`), Remix, SvelteKit, and edge workers:

```ts
import { createFormSubmitHandler } from "@dyrected/plugin-form-builder/proxy";

export const POST = createFormSubmitHandler({
  dyrectedUrl: process.env.DYRECTED_URL!,
  secret: process.env.FORM_BUILDER_SECRET!,
});
```

`dyrectedUrl` and `secret` also accept getter functions (`() => process.env.FORM_BUILDER_SECRET!`) if you read runtime environment variables per request.

## 5. Render forms on your site

- React / Next.js: import from `@dyrected/plugin-form-builder/react`
- Vue / Nuxt: import from `@dyrected/plugin-form-builder/vue`
- Shared validation and client helpers: import from `@dyrected/plugin-form-builder/client`

## Forms in code

You can seed initial forms from your config. Each form is created once and matched by `slug`. After that it belongs to your editors: deploys do not overwrite it, and a deleted form stays deleted. This requires `@dyrected/core` 2.36 or later.

```ts
formBuilderPlugin({
  forms: [
    {
      slug: "contact-us",
      name: "Contact us",
      fields: [{ name: "email", label: "Email", type: "email" }],
    },
  ],
});
```

## Options reference

| Option | Default | Description |
| --- | --- | --- |
| `secretName` | `"FORM_BUILDER_SECRET"` | Name of the project secret used to HMAC-verify incoming submissions |
| `access` | `"user != null"` | Access expression controlling who can build forms and read submissions in the admin |

## Collections and endpoints added

- `form-builder_forms`: form definitions, fields, and settings
- `form-builder_submissions`: submitted entries, status (`new`, `read`, `spam`), and idempotency keys
- `POST /api/webhooks/form-builder/submit`: signed inbound submission endpoint

Removing the plugin from `plugins` does not delete these collections or submitted entries.

## Develop

```bash
npm run build      # build dist/
npm run typecheck  # tsc --noEmit
npm test           # contract, layout, and admin tests
```

## Links

- Documentation: https://docs.dyrected.com/docs/deployment-and-operations/plugins-and-extensions/form-builder
- Source: https://github.com/Dyrected/dyrected
- Issues: https://github.com/Dyrected/dyrected/issues

## License

BUSL-1.1
