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
- Self-hosted: `secretRef("RESEND_API_KEY")` or `process.env.RESEND_API_KEY`, with the value in `.env`.
- `secretRef()` needs `@dyrected/core` 2.47 or later. On an older version it fails at delivery with "`config.secrets` is not set": upgrade and redeploy.

The notifications plugin retries failed messages from a scheduled task, so a self-hosted app also needs the task runner (see `self-hosted.md`).

If `config.email.send` is configured in core, the notifications plugin falls back to it when no separate email channel is named.

### Email rule formats, multiple recipients, and dynamic form fields

Email rules support four formats in both `notify` rules and the admin Rules tab:

- `"text"` (default): plain text.
- `"rich"`: basic formatting from the rich text editor.
- `"html"`: branded email-safe HTML (tables, inline styles, and `https://` images). Scripts, event handlers, and unsafe URLs/CSS are stripped, and `{{ placeholders }}` are always HTML-escaped.
- `"template"`: reuses an active entry from Dyrected's `__email_templates` collection (`template: "<purpose>"`), including external provider templates.

For collections with JSON fields like `form-builder_submissions.data`, use `{{ doc.data | entries }}` (readable lines/paragraphs) or `{{ doc.data | table }}` (email-safe table rows). Pass comma-separated addresses or an array in `to` to fan out to multiple deduplicated recipients.

Say which settings are missing, by name, and how to set each. Don't invent credentials, and ask before sending a real message.
