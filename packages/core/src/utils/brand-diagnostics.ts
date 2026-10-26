import type { AdminConfig } from "../types/admin.js";
import {
  colorDistance,
  contrastRatio,
  parseDensity,
  parseHsl,
  parseRadius,
  toRawHsl,
  type Hsl,
} from "./brand-colors.js";

export interface BrandingDiagnostic {
  path: string;
  message: string;
  /** The configured value the message is about. */
  value: string;
}

const LIGHT_BACKGROUND: Hsl = { h: 77.14, s: 100, l: 98.97 };
const DARK_BACKGROUND: Hsl = { h: 240, s: 10, l: 4 };

/**
 * Colours closer than this (of a possible 441 in RGB) are effectively the same, so a filled button
 * would vanish into the page. Luminance contrast is the wrong test here: the default neon lime is a
 * vivid fill that stands out on a pale page even though their brightness is similar.
 */
const MIN_BUTTON_DISTANCE = 40;


/**
 * Problems with `admin.branding` that would make the admin hard to use, as warnings the dashboard
 * can show. It checks that every colour can be read, that filled buttons stand out from the page,
 * and that the shape options hold known values. Button labels need no check: they are always white
 * or near-black, whichever reads better (see `primaryForeground`).
 *
 * Link and accent text need no warning: the admin adjusts them to stay legible (see `pickLinkColor`).
 */
export function collectBrandingDiagnostics(admin: Pick<AdminConfig, "branding"> | undefined): BrandingDiagnostic[] {
  const branding = admin?.branding;
  if (!branding) return [];
  const issues: BrandingDiagnostic[] = [];

  const colors: Array<["primaryColor" | "accentColor" | "linkColor", string | undefined]> = [
    ["primaryColor", branding.primaryColor],
    ["accentColor", branding.accentColor],
    ["linkColor", branding.linkColor],
  ];
  for (const [key, value] of colors) {
    if (value && !parseHsl(toRawHsl(value))) {
      issues.push({
        path: `admin.branding.${key}`,
        value,
        message: `"${value}" is not a colour the admin understands, so it is ignored. Use a hex value such as #2563eb, a name such as blue, or hsl(217 91% 60%).`,
      });
    }
  }

  const primary = branding.primaryColor ? parseHsl(toRawHsl(branding.primaryColor)) : null;
  if (primary && branding.primaryColor) {
    for (const [mode, background] of [["light", LIGHT_BACKGROUND], ["dark", DARK_BACKGROUND]] as const) {
      if (colorDistance(primary, background) < MIN_BUTTON_DISTANCE) {
        issues.push({
          path: "admin.branding.primaryColor",
          value: branding.primaryColor,
          message: `${branding.primaryColor} is almost the same as the ${mode} mode page background, so filled buttons and the active menu item will barely stand out. Pick a shade with more contrast.`,
        });
      }
    }
  }

  if (branding.radius !== undefined && parseRadius(branding.radius) === null) {
    issues.push({
      path: "admin.branding.radius",
      value: branding.radius,
      message: `"${branding.radius}" is not a valid corner radius, so it is ignored. Use none, sm, md, lg, xl, or a length such as 6px or 0.4rem.`,
    });
  }
  if (branding.density !== undefined && parseDensity(branding.density) === null) {
    issues.push({
      path: "admin.branding.density",
      value: branding.density,
      message: `"${branding.density}" is not a valid density, so it is ignored. Use compact, comfortable or spacious.`,
    });
  }
  if (branding.sidebar !== undefined && !["neutral", "tinted", "brand"].includes(branding.sidebar)) {
    issues.push({
      path: "admin.branding.sidebar",
      value: String(branding.sidebar),
      message: `"${branding.sidebar}" is not a valid sidebar style, so the neutral sidebar is used. Use neutral, tinted or brand.`,
    });
  }

  return issues;
}
