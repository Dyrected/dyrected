import type { GlobalConfig } from "@dyrected/core";
import { SETTINGS_SLUG } from "../shared/load-settings.js";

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
