# Create a responsive image library

Editors need a reusable image library with predictable generated sizes for cards, hero sections, and thumbnails.

Use upload image sizes so one source image can serve multiple frontend layouts without custom per-page handling.

```ts
import { defineCollection, defineTextField, defineTextareaField } from "@dyrected/core";

export const Media = defineCollection({
  slug: "media",
  admin: { useAsTitle: "alt" },
  upload: {
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
    maxFileSize: 10 * 1024 * 1024,
    adminThumbnail: "card",
    imageSizes: [
      { name: "card", width: 640, height: 480, fit: "cover" },
      { name: "hero", width: 1600, height: 900, fit: "cover" },
    ],
  },
  fields: [
    defineTextField({ name: "alt", label: "Alternative text", required: true }),
    defineTextareaField({ name: "caption", label: "Caption" }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/responsive-image-library
