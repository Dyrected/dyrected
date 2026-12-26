# Create a site settings global

You need one shared place for site name, support details, and other site-wide settings.

Use a global for singleton content that should be edited once and reused across the site or app.

```ts
import { defineEmailField, defineGlobal, defineTextField, defineUrlField } from "@dyrected/core";

export const SiteSettings = defineGlobal({
  slug: "site-settings",
  label: "Site settings",
  initialData: {
    siteName: "Acme Studio",
    supportEmail: "hello@example.com",
  },
  fields: [
    defineTextField({ name: "siteName", label: "Site name", required: true }),
    defineTextField({ name: "tagline", label: "Tagline", defaultValue: "" }),
    defineEmailField({
      name: "supportEmail",
      label: "Support email",
      required: true,
    }),
    defineUrlField({
      name: "primaryCta",
      label: "Primary call to action",
    }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/site-settings-global
