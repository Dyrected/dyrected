# Model a relationship and its reverse lookup

One record should point to another record, and you also want the reverse view without storing duplicate data.

Store the owning relationship on one side and use a join field for the reverse lookup when you need one-to-many content structures.

```ts
import { defineCollection, defineJoinField, defineRelationshipField, defineTextField } from "@dyrected/core";

export const Users = defineCollection({
  slug: "users",
  auth: true,
  fields: [
    defineTextField({ name: "name", label: "Name", required: true }),
    defineJoinField({
      name: "posts",
      label: "Posts",
      collection: "posts",
      on: "author",
      limit: 20,
    }),
  ],
});

export const Posts = defineCollection({
  slug: "posts",
  fields: [
    defineTextField({ name: "title", label: "Title", required: true }),
    defineRelationshipField({
      name: "author",
      label: "Author",
      relationTo: "users",
      required: true,
    }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/relationship-and-reverse-join
