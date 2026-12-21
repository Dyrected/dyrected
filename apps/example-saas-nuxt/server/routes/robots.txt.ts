import { loadSeoSettings } from "@dyrected/plugin-seo";
import { seo } from "~~/seo";

export default defineEventHandler(async (event) => {
  setHeader(event, "content-type", "text/plain");
  // Editors can switch on "Block search engines" or add paths in the SEO settings, so robots.txt reads them.
  return seo.robotsTxt(await loadSeoSettings(dyrectedClient(event)));
});
