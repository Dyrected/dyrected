# Configure preview URLs with postMessage live preview

Editors need to preview draft content on the real route before it is published.

Set a relative `previewUrl`, prefer `previewMode: 'postMessage'`, and reserve token mode for routes that cannot receive browser messages.

```ts
import { defineCollection, defineTextField, expr } from "@dyrected/core";

export const Docs = defineCollection({
  slug: "docs",
  admin: {
    useAsTitle: "title",
    previewUrl: expr.ifElse("slug", expr.concat("/docs/", "slug"), null),
    previewMode: "postMessage",
    urlPattern: "/docs/{slug}",
  },
  fields: [
    defineTextField({ name: "title", label: "Title", required: true }),
    defineTextField({ name: "slug", label: "Slug", required: true, unique: true }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/preview-url-token-mode
