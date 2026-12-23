import { createSeo } from "@dyrected/plugin-seo/meta";
import { seoOptions } from "../../seo-options";

/** One place to ask for a page's metadata, for example `seo.next("pages", page)`. */
export const seo = createSeo(seoOptions);
