# Create a navigation global with nested links

Editors need to manage shared site navigation without hardcoding links into the frontend.

Use a global with repeatable link rows so navigation stays editable, structured, and reused across pages.

```ts
import { defineArrayField, defineGlobal, defineTextField, defineUrlField } from "@dyrected/core";

export const Navigation = defineGlobal({
  slug: "navigation",
  label: "Navigation",
  fields: [
    defineArrayField({
      name: "items",
      label: "Navigation items",
      fields: [
        defineTextField({ name: "label", label: "Label", required: true }),
        defineUrlField({ name: "link", label: "Link", required: true }),
        defineArrayField({
          name: "children",
          label: "Child links",
          fields: [
            defineTextField({ name: "label", label: "Label", required: true }),
            defineUrlField({ name: "link", label: "Link", required: true }),
          ],
        }),
      ],
    }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/navigation-global-links
