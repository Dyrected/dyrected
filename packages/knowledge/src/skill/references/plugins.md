# Forms, email and SEO

Use the official plugin when it covers the need. It gives editors an admin screen you would otherwise build yourself.

| Need | Package |
| --- | --- |
| Forms built in the admin, with spam protection and submissions | `@dyrected/plugin-form-builder` |
| Email, Slack and other messages when something happens | `@dyrected/plugin-notifications` |
| SEO fields, social previews, sitemap helpers | `@dyrected/plugin-seo` |

Read the plugin's README in `node_modules` before configuring it. Plugin versions don't follow the core version, so check the registry and don't copy the core version number.

## Turning a plugin on takes up to three steps

1. Install the package.
2. Add it to `plugins` in `dyrected.config.ts`.
3. In Next.js and React, register its admin screen. Nuxt does this by itself.

```tsx
"use client";
import { DyrectedAdmin } from "@dyrected/next/admin";
import formBuilderAdmin from "@dyrected/plugin-form-builder/admin";
import { mergeAdminComponents } from "@dyrected/react";

const components = mergeAdminComponents(formBuilderAdmin);

export function AdminClient() {
  return <DyrectedAdmin components={components} />;
}
```

A forms page in the admin doesn't put a form on the website. The site also needs the form component and the signed submit route from `@dyrected/plugin-form-builder/proxy`, plus the `FORM_BUILDER_SECRET` secret.

## Email

Nothing is sent until a provider is configured. The notifications plugin takes `resend`, `seamailer`, `ses` or `smtp`; Cloud can't use SMTP. How you pass a key depends on where the app runs:

- Cloud: `secretRef("RESEND_API_KEY")`, then `npx dyrected secrets set RESEND_API_KEY --stdin`.
- Self-hosted: `process.env.RESEND_API_KEY` from `.env`. `secretRef()` fails there unless the config has a `secrets` provider, even though the plugin README shows it.

The notifications plugin retries failed messages from a scheduled task, so a self-hosted app also needs the task runner (see `self-hosted.md`).

Say which settings are missing, by name, and how to set each. Don't invent credentials, and ask before sending a real message.
