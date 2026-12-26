# Create a document download library

Editors need a dedicated place to manage downloadable files instead of attaching them ad hoc in many records.

Create an upload-enabled collection for documents so downloads stay reusable, searchable, and consistently described.

```ts
import { defineCollection, defineTextField, defineTextareaField } from "@dyrected/core";

export const Documents = defineCollection({
  slug: "documents",
  admin: { useAsTitle: "title" },
  upload: {
    allowedMimeTypes: [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ],
    maxFileSize: 20 * 1024 * 1024,
  },
  fields: [
    defineTextField({ name: "title", label: "Title", required: true }),
    defineTextareaField({ name: "summary", label: "Summary" }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/document-download-library
