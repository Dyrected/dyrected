import { hint } from "./env.js";
import type { SeoSettings } from "./types.js";

/** The global editors use for site-wide defaults. It starts with the plugin's name, like everything the plugin adds. */
export const SETTINGS_SLUG = "seo_settings";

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
