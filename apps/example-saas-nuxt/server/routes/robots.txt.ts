import { buildRobotsTxt } from "@dyrected/plugin-seo";
import { seoOptions } from "../../seo-options";

export default defineEventHandler((event) => {
  setHeader(event, "content-type", "text/plain");
  return buildRobotsTxt({ disallow: ["/admin"] }, `${seoOptions.siteUrl}/sitemap.xml`);
});
