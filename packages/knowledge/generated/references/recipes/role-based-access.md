# Restrict content operations by user role

Different roles should have different permissions for reading, editing, publishing, or deleting content.

Check user roles in collection access control so each operation matches the responsibilities of the current user.

```ts
import { defineCollection, defineTextField } from "@dyrected/core";

export const Articles = defineCollection({
  slug: "articles",
  access: {
    read: () => true,
    create: ({ user }) => user?.roles?.some((role) => role === "editor" || role === "admin") ?? false,
    update: ({ user }) => user?.roles?.some((role) => role === "editor" || role === "admin") ?? false,
    delete: ({ user }) => user?.roles?.includes("admin") ?? false,
  },
  fields: [defineTextField({ name: "title", label: "Title", required: true })],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/role-based-access
