import { seo } from "~~/seo";

export default defineEventHandler((event) => {
  setHeader(event, "content-type", "text/plain");
  return seo.robotsTxt();
});
