import { defineCollection } from "@dyrected/core";

const staff = "user != null && user.service == null";
const formSubmitter = "user != null && user.service == 'form-builder/submit'";

export const Media = defineCollection({
  slug: "media",
  labels: { plural: "Media", singular: "Media" },
  upload: true,
  access: {
    read: "true",
    create: `(${staff}) || (${formSubmitter})`,
    update: staff,
    delete: `(${staff}) || (${formSubmitter})`,
  },
  fields: [{ name: "alt", type: "text", label: "Alt Text" }],
});
