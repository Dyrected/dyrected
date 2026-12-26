# Generate a slug from a title

You want readable URLs without asking editors to hand-author slugs for every document.

Generate the slug on the server and optionally mirror it live in Admin so titles and URL fields stay aligned.

```ts
import { defineCollection, defineTextField, expr } from "@dyrected/core";

export const toSlug = (value: unknown) =>
  String(value ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

export const Posts = defineCollection({
  slug: "posts",
  hooks: {
    beforeChange: [
      ({ data, operation }) => {
        if (operation === "create" || data.title !== undefined) {
          return { ...data, slug: toSlug(data.title) };
        }
        return data;
      },
    ],
  },
  fields: [
    defineTextField({ name: "title", label: "Title", required: true }),
    defineTextField({
      name: "slug",
      label: "Slug",
      required: true,
      unique: true,
      promoted: true,
      admin: {
        hooks: {
          onChange: expr.ifElse(
            expr.empty("value"),
            expr.ifElse(expr.notEmpty("siblingData.title"), expr.slugify("siblingData.title"), "value"),
            "value",
          ),
        },
      },
    }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/auto-slug
