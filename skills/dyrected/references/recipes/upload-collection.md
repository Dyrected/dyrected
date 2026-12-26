# Create a media upload collection

Editors need a proper place to upload and reuse files instead of scattering media fields across unrelated documents.

Create a dedicated upload collection with file rules and metadata fields so media can be managed and reused cleanly.

```ts
import { defineCollection, defineTextField, defineTextareaField } from "@dyrected/core";

export const Media = defineCollection({
  slug: "media",
  upload: {
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
    maxFileSize: 10 * 1024 * 1024,
  },
  fields: [
    defineTextField({ name: "alt", label: "Alternative text", required: true }),
    defineTextareaField({ name: "caption", label: "Caption" }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/upload-collection
