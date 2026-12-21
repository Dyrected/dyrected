import type { AdminComponents } from "@dyrected/react";
import { SeoPreview } from "./preview.js";

/** Register with `<DyrectedAdmin components={mergeAdminComponents(seoAdmin, myComponents)} />`. */
const components = {
  fields: { "seo.preview": SeoPreview },
} satisfies AdminComponents;

export default components;
