import { definePlugin } from "@dyrected/core";
import type { PluginOptionField } from "@dyrected/core";
import { collectionSettings } from "../shared/resolve.js";
import { SETTINGS_SLUG } from "../shared/load-settings.js";
import { seoSettingsGlobal } from "./settings.js";
import type { PreviewSettings, SeoOptions } from "../shared/types.js";

export * from "../shared/index.js";

const optionsSchema: PluginOptionField[] = [
  { name: "siteUrl", type: "url", required: true, label: "Site address", placeholder: "https://example.com", description: "Public origin used to build canonical URLs and sitemap entries." },
  { name: "siteName", type: "text", label: "Site name", placeholder: "Acme Corp", description: "Default site name added to social share cards and fallback titles." },
  { name: "titleTemplate", type: "text", label: "Title template", placeholder: "%s | Acme Corp", description: "Use %s for the page's own title." },
  { name: "tab", type: "text", label: "Admin tab", defaultValue: "SEO", description: "Tab the SEO fields are shown on in the editor. Leave empty to show them with the other fields." },
  { name: "mediaCollection", type: "text", label: "Media collection", ui: "collection", collectionFilter: { upload: true }, description: "Upload collection used for default social images and organization logos." },
  { name: "settings", type: "boolean", label: "Site settings in the admin", defaultValue: false, description: "Adds an SEO settings global so editors can customize metadata defaults." },
  { name: "settingsAccess", type: "text", label: "Who can change the site settings", ui: "access", description: "Controls who can update the SEO settings global." },
];

/** The SEO fields added to each collection, as one group on its own tab. */
function seoGroup(mediaCollection: string, preview: PreviewSettings, tab: string, hasSettings: boolean) {
  // The same order `resolveSeo` picks the share image in, so the empty field shows what the page will use.
  const { imageField } = preview.collection;
  const placeholder = [
    ...(imageField ? [`{{ doc.${imageField} }}`] : []),
    ...(hasSettings ? [`{{ ${SETTINGS_SLUG}.defaultImage }}`] : []),
  ];
  return {
    name: "seo",
    type: "object" as const,
    label: "SEO and social",
    ...(tab ? { admin: { tab } } : {}),
    fields: [
      { name: "preview", type: "json" as const, label: "Preview", admin: { component: "seo.preview", hideLabel: true, seo: preview } as Record<string, unknown> },
      { name: "metaTitle", type: "text" as const, label: "SEO title", admin: { description: "Leave empty to use the page title. Around 60 characters or fewer reads best in search." } },
      { name: "metaDescription", type: "textarea" as const, label: "SEO description", admin: { description: "Around 155 characters or fewer reads best in search." } },
      { name: "image", type: "image" as const, relationTo: mediaCollection, label: "Social image", admin: { description: "Shown when the page is shared. 1200 × 630 works well.", placeholder } },
      { name: "canonicalUrl", type: "text" as const, label: "Canonical address", admin: { description: "Only set this when another address is the main one for this content." } },
      { name: "noindex", type: "boolean" as const, label: "Hide from search engines" },
    ],
  };
}

/**
 * Adds SEO and social fields to your collections, a live Google and social preview in the editor, and helpers
 * for your site's metadata, sitemap and robots.txt.
 *
 * @example
 * seoPlugin({ siteUrl: "https://example.com", siteName: "Acme", collections: { pages: {}, posts: { path: "/blog/{slug}" } } })
 */
export const seoPlugin = definePlugin<SeoOptions>((options) => {
  const mediaCollection = options?.mediaCollection ?? "media";
  return {
    name: "seo",
    pluginApi: 1,
    requires: { core: "^2.28.0" },
    optionsSchema,
    codeOptions: ["collections", "robots", "indexable", "i18n"],
    adminEntry: "@dyrected/plugin-seo/admin",
    permissions: { egress: [] },
    config: (config, ctx) => {
      if (!/^https?:\/\//.test(options.siteUrl)) throw new Error(`seoPlugin needs \`siteUrl\` to be a full address such as "https://example.com", but got "${options.siteUrl}".`);
      const settings = collectionSettings(options);
      const slugs = Object.keys(settings);
      if (slugs.length === 0) throw new Error("seoPlugin needs at least one collection in `collections`.");
      const missing = slugs.filter((slug) => !config.collections.some((collection) => collection.slug === slug));
      if (missing.length > 0) throw new Error(`seoPlugin was given collections that do not exist: ${missing.join(", ")}. Add them to \`collections\` in your config first.`);
      const clashing = slugs.filter((slug) => config.collections.find((collection) => collection.slug === slug)!.fields.some((field) => "name" in field && field.name === "seo"));
      if (clashing.length > 0) throw new Error(`seoPlugin adds a field named "seo", but ${clashing.join(", ")} already ${clashing.length === 1 ? "has" : "have"} one. Remove your own "seo" field from ${clashing.length === 1 ? "that collection" : "those collections"}; the plugin's has title, description, social image, canonical address and noindex, and your saved values for metaTitle and metaDescription keep working.`);
      const i18n = options.i18n;
      if (i18n) {
        if (i18n.locales.length === 0) throw new Error("seoPlugin needs at least one language in `i18n.locales`.");
        if (!i18n.locales.includes(i18n.defaultLocale)) throw new Error(`seoPlugin's \`i18n.defaultLocale\` is "${i18n.defaultLocale}", which is not in \`i18n.locales\` (${i18n.locales.join(", ")}).`);
      }
      const languageFields = (slug: string) => {
        if (!i18n) return [];
        const existing = new Set(config.collections.find((collection) => collection.slug === slug)!.fields.map((field) => ("name" in field ? field.name : "")));
        const localeField = i18n.localeField ?? "locale";
        const keyField = i18n.translationKeyField ?? "translationKey";
        return [
          ...(existing.has(localeField) ? [] : [{ name: localeField, type: "select" as const, label: "Language", defaultValue: i18n.defaultLocale, options: i18n.locales.map((locale) => ({ label: locale, value: locale })) }]),
          ...(existing.has(keyField)
            ? []
            : [{ name: keyField, type: "text" as const, label: "Translation key", admin: { description: "Give every language version of this page the same key, for example \"about\", so search engines can link them." } }]),
        ];
      };
      return ctx.compose(config, ...(options.settings === false ? [] : [ctx.addGlobal(seoSettingsGlobal(mediaCollection, options.settingsAccess ?? "user != null"))]), ...slugs.map((slug) => ctx.extendCollection(slug, {
            fields: [
              ...languageFields(slug),
              seoGroup(
                mediaCollection,
                {
                  siteUrl: options.siteUrl,
                  siteName: options.siteName,
                  titleTemplate: options.titleTemplate,
                  collection: settings[slug]!,
                },
                options.tab ?? "SEO",
                options.settings !== false,
              ),
            ],
          })));
    },
  };
});
