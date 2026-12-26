# Rename a field without orphaning existing data

You need to change a field name on a live schema without breaking the documents that already exist.

Use renameTo and a safe default so old data keeps working while the schema evolves toward the new field name.

```ts
import { defineCollection, defineTextField } from "@dyrected/core";

export const Customers = defineCollection({
  slug: "customers",
  fields: [
    defineTextField({
      name: "fullName",
      label: "Full name",
      renameTo: "name",
      defaultValue: "",
      required: true,
    }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/safe-field-rename
