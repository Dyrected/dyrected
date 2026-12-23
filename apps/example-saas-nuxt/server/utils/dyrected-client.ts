import { createClient } from "@dyrected/sdk";
import type { H3Event } from "h3";

/**
 * A client for server routes such as the sitemap. It reads over HTTP with the SDK, the same way the site does,
 * so it works on Dyrected Cloud and on a self-hosted app alike. It sees what a visitor can read.
 */
export function dyrectedClient(event: H3Event) {
  const config = useRuntimeConfig().public.dyrected as { baseUrl?: string; apiKey?: string; projectId?: string; siteId?: string };
  const base = config.baseUrl ?? "";
  return createClient({
    baseUrl: base.startsWith("/") ? `${getRequestURL(event).origin}${base}` : base,
    apiKey: config.apiKey,
    projectId: config.projectId ?? config.siteId,
  });
}
