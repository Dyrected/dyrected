# Add draft, review, and publishing states

Content should move through draft and review before the right person is allowed to publish it.

Attach Dyrected's editorial workflow so documents move through named states instead of going live immediately.

```ts
import { defineCollection, defineRichTextField, defineTextField, publishingWorkflow } from "@dyrected/core";

export const Posts = defineCollection({
  slug: "posts",
  workflow: publishingWorkflow(),
  fields: [
    defineTextField({ name: "title", label: "Title", required: true }),
    defineRichTextField({ name: "body", label: "Body", required: true }),
  ],
});
```

Docs: https://docs.dyrected.com/docs/examples-and-recipes/library/editorial-publishing-workflow
