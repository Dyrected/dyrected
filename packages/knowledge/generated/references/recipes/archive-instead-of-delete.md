# Archive records instead of deleting them

Content should disappear from normal views without being permanently deleted from the database.

Use an `archived` flag plus read and delete rules so records can be retired safely instead of destroyed.

```ts
import { defineBooleanField, defineCollection, defineTextField } from "@dyrected/core";

export const Announcements = defineCollection({
  slug: "announcements",
  access: {
    read: ({ user }) =>
      user?.roles?.includes("admin") ? true : { archived: { equals: false } },
    create: ({ user }) => Boolean(user),
    update: ({ user }) => Boolean(user),
    delete: () => false,
  },
  fields: [
    defineTextField({ name: "title", label: "Title", required: true }),
    defineBooleanField({
      name: "archived",
      label: "Archived",
      defaultValue: false,
    }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/archive-instead-of-delete
