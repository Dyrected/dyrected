import { buildSitemapXml, sitemapEntries } from "@dyrected/plugin-seo";
import { seoOptions } from "~~/seo-options";

export default defineEventHandler(async (event) => {
  setHeader(event, "content-type", "application/xml");
  return buildSitemapXml(await sitemapEntries(dyrectedClient(event), seoOptions));
});
