import { createClient } from "@dyrected/sdk";
import { buildSitemapXml, sitemapEntries } from "@dyrected/plugin-seo";
import { seoOptions } from "../../seo-options";

/**
 * Reads the pages over HTTP with the SDK, the same way the site does, so this works on Dyrected Cloud and on a
 * self-hosted app alike. It lists what a visitor can read.
 */
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig().public.dyrected as { baseUrl?: string; apiKey?: string; projectId?: string; siteId?: string };
  const base = config.baseUrl ?? "";
  const client = createClient({
    baseUrl: base.startsWith("/") ? `${getRequestURL(event).origin}${base}` : base,
    apiKey: config.apiKey,
    projectId: config.projectId ?? config.siteId,
  });
  setHeader(event, "content-type", "application/xml");
  return buildSitemapXml(await sitemapEntries(client, seoOptions));
});
