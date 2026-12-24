# @dyrected/plugin-form-builder

Build forms in the [Dyrected](https://dyrected.com) admin, render them in **React (Next.js)** or **Vue (Nuxt)**, and collect every submission with built-in spam protection, file uploads, CSV export, and compatibility with `@dyrected/plugin-notifications`.

Works in both self-hosted apps and **Dyrected Cloud**.

## What you get

- **Visual form builder** in the admin (drag-to-reorder fields, live preview, duplicate/delete actions).
- **8 field types:** Text, Email, Phone, Date, Dropdown, Checkbox, File Upload, and Hidden.
- **Spam protection:** Honeypot check, optional server-verified Turnstile or reCAPTCHA, per-form/per-visitor rate limits, and idempotency keys to stop duplicate submits.
- **Signed submission proxy:** Browser forms post to your app's own route handler, which signs and forwards the request to `/api/webhooks/form-builder/submit` — no direct public write access required.
- **Submissions & CSV export:** Read submissions in the admin and export them with formula-injection escaping.
- **Notifications ready:** Every saved submission fires standard `afterChange` hooks on `form-builder_submissions`, so `@dyrected/plugin-notifications` rules work out of the box.

## 1. Install

```bash
npm install @dyrected/plugin-form-builder
```

## 2. Add it to your config

```ts
// dyrected.config.ts
import { defineConfig } from "@dyrected/core";
import { formBuilderPlugin } from "@dyrected/plugin-form-builder";

export default defineConfig({
  // ...
  plugins: [
    formBuilderPlugin({
      secretName: "FORM_BUILDER_SECRET",
      access: "user != null",
    }),
  ],
});
```

Set `FORM_BUILDER_SECRET` in your environment (or Dyrected Cloud **Developer → Secrets**).

## 3. Register the admin UI

Nuxt apps pick up the admin page automatically. In a **Next.js / React** app, pass the admin entry where you render `<AdminUI>`:

```tsx
import { AdminUI, mergeAdminComponents } from "@dyrected/admin";
import formBuilderAdmin from "@dyrected/plugin-form-builder/admin";

<AdminUI components={mergeAdminComponents(formBuilderAdmin, myComponents)} />
```

## 4. Expose the signed submission proxy

Add a server route in your frontend app using `@dyrected/plugin-form-builder/proxy` so the browser never calls the webhook secret directly:

```ts
import { createFormSubmitHandler } from "@dyrected/plugin-form-builder/proxy";
```

See the exported types in `@dyrected/plugin-form-builder/proxy` for Next.js and Nuxt handler options (including your Dyrected API URL and `FORM_BUILDER_SECRET`).

## 5. Render forms on your site

- **React / Next.js:** import from `@dyrected/plugin-form-builder/react`
- **Vue / Nuxt:** import from `@dyrected/plugin-form-builder/vue`
- **Shared validation & client helpers:** import from `@dyrected/plugin-form-builder/client`

## Forms in code

```ts
formBuilderPlugin({
  forms: [{ slug: "contact-us", name: "Contact us", fields: [{ name: "email", label: "Email", type: "email" }] }],
});
```

Each form is created once, matched by `slug`. After that it belongs to your editors: deploys do not overwrite it, and a deleted form stays deleted. Needs `@dyrected/core` 2.36 or later.

## Options reference

| Option | Default | Description |
|---|---|---|
| `secretName` | `"FORM_BUILDER_SECRET"` | Name of the project secret used to HMAC-verify incoming submissions. |
| `access` | `"user != null"` | Access expression controlling who can build forms and read submissions in the admin. |

## Collections & endpoints added

- `form-builder_forms` — form definitions, fields, and settings
- `form-builder_submissions` — submitted entries, status (`new`, `read`, `spam`), and idempotency keys
- `POST /api/webhooks/form-builder/submit` — signed inbound submission endpoint

> Removing the plugin from `plugins` does **not** delete these collections or submitted entries.

## Develop

```bash
npm run build      # build dist/
npm run typecheck  # tsc --noEmit
npm test           # contract, layout, and admin tests
```

## License

BSL-1.1
