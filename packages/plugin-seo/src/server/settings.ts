import type { GlobalConfig } from "@dyrected/core";
import { hint } from "../shared/env.js";
import type { SeoSettings } from "../shared/types.js";

/** The global editors use for site-wide defaults. It starts with the plugin's name, like everything the plugin adds. */
export const SETTINGS_SLUG = "seo_settings";

/** The global's definition. `read` is public, because your site reads it to build every page's tags. */
export function seoSettingsGlobal(mediaCollection: string, update: string): GlobalConfig<any> {
  return {
    slug: SETTINGS_SLUG,
    label: "SEO settings",
    access: { read: "true", update },
    fields: [
      { name: "siteName", type: "text", label: "Site name", admin: { description: "Added to page titles and shown on share cards." } },
      { name: "titleTemplate", type: "text", label: "Title template", admin: { description: "How page titles are written. Use %s for the page's own title, for example %s | Acme." } },
      { name: "defaultDescription", type: "textarea", label: "Default description", admin: { description: "Used for pages that have no SEO description of their own." } },
      { name: "defaultImage", type: "image", relationTo: mediaCollection, label: "Default social image", admin: { description: "Used when a page has no social image. 1200 × 630 works well." } },
      { name: "twitterHandle", type: "text", label: "X account", admin: { description: "For example @acme. Shown on share cards." } },
      {
        name: "blockSearchEngines",
        type: "boolean",
        label: "Block search engines",
        admin: { description: "Switch this on for a site that is not ready or is a staging copy. Every page gets a noindex tag and robots.txt blocks everything." },
      },
      {
        name: "disallow",
        type: "array",
        label: "Keep crawlers out of",
        fields: [{ name: "path", type: "text", label: "Path", required: true, admin: { placeholder: "/private" } }],
      },
      { name: "blockAiCrawlers", type: "boolean", label: "Block AI crawlers", admin: { description: "Asks the well-known AI training and search crawlers to stay out." } },
      {
        name: "organization",
        type: "object",
        label: "Organisation",
        fields: [
          { name: "name", type: "text", label: "Name" },
          { name: "logo", type: "image", relationTo: mediaCollection, label: "Logo" },
          {
            name: "sameAs",
            type: "array",
            label: "Profiles",
            fields: [{ name: "url", type: "url", label: "Address", required: true }],
          },
        ],
      },
    ],
  };
}

/** Anything that can read a global: an SDK client or a Server API client. */
export interface SettingsSource {
  global(slug: string): { get(args?: { depth?: number }): Promise<unknown> };
}

/**
 * Reads what editors saved in the SEO settings. It returns an empty object when nothing was saved or the
 * settings cannot be read, so a page never fails because of it.
 *
 * @param source An SDK client (`createClient`) or a Server API client (`createServerClient`).
 */
export async function loadSeoSettings(source: SettingsSource | object): Promise<SeoSettings> {
  try {
    const found = await (source as SettingsSource).global(SETTINGS_SLUG).get({ depth: 1 });
    return (found ?? {}) as SeoSettings;
  } catch (error) {
    hint("settings", `Could not read the SEO settings, so the code options are used. ${error instanceof Error ? error.message : ""}`.trim());
    return {};
  }
}
