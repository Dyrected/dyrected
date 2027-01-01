import { defineCollection, defineConfig, defineImageField, defineTextField } from "../index.js";

const Media = defineCollection({ slug: "media", upload: true, fields: [defineTextField({ name: "alt" })] });
const Posts = defineCollection({
  slug: "posts",
  admin: { useAsTitle: "title" },
  fields: [defineTextField({ name: "title", required: true }), defineImageField({ name: "cover", relationTo: "media" })],
});
export default defineConfig({ collections: [Media, Posts], globals: [] });

// The slug is still checked when the caller names the valid ones.
// @ts-expect-error "meda" is not one of the slugs
defineImageField<"media">({ name: "cover", relationTo: "meda" });
