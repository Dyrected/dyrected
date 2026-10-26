import React, { useMemo } from "react";
import { useDyrected } from "../../providers/dyrected-context";

import {
  formatHsl,
  makeReadable,
  parseDensity,
  parseHsl,
  parseRadius,
  pickLinkColor,
  primaryForeground,
  sidebarTokens,
  toRawHsl,
  type Hsl,
  type SidebarStyle,
} from "@dyrected/core";

const DEFAULT_ACCENT = "259 100% 62%";

/** Page and card backgrounds the admin draws text on, used to check that links stay legible. */
const BACKGROUNDS: Record<"light" | "dark", Hsl[]> = {
  light: [
    { h: 77.14, s: 100, l: 98.97 },
    { h: 0, s: 0, l: 100 },
  ],
  dark: [
    { h: 240, s: 10, l: 4 },
    { h: 240, s: 8, l: 7 },
  ],
};

/** How much of the brand hue the page and cards may show, as saturation. Kept very low on purpose. */
export const PAGE_TINT_MAX_SATURATION = { light: 12, dark: 14 } as const;

interface BrandInput {
  primary?: string;
  accent?: string;
  link?: string;
  sidebar?: SidebarStyle;
  radius?: string;
  density?: string;
  fontSans?: string;
  fontSerif?: string;
}

/**
 * Builds the CSS variable declarations for one theme.
 *
 * Besides the primary and accent, the neutral surfaces the base stylesheet tints with Dyrected's
 * own palette (hover and selected backgrounds, muted panels, borders) are re-derived from the
 * brand hues, so a branded admin does not show stray violet or lime. Links use whichever of the
 * link colour, accent and primary is readable on the theme's background, adjusted in lightness
 * only when none is.
 *
 * Exported for testing.
 */
export function buildBrandTokens(input: BrandInput, mode: "light" | "dark"): string {
  const hasCustomPrimary = Boolean(input.primary);
  const hasCustomAccent = Boolean(input.accent);
  const hasColors = hasCustomPrimary || hasCustomAccent || Boolean(input.link);

  const fonts = `
    ${input.fontSans ? `--font-sans: ${input.fontSans};` : ""}
    ${input.fontSerif ? `--font-serif: ${input.fontSerif};` : ""}`;
  if (!hasColors) return fonts;

  const primaryHsl = toRawHsl(input.primary || "#B6FF2E");
  // Accent (the `--intelligence` token) is the second brand colour. When it isn't set
  // explicitly, fall back to a custom primary, then the default violet — this keeps
  // single-`primaryColor` configs looking unchanged.
  const accentHsl = hasCustomAccent
    ? toRawHsl(input.accent)
    : hasCustomPrimary
      ? primaryHsl
      : DEFAULT_ACCENT;
  const fg = primaryForeground(primaryHsl);
  const primary = parseHsl(primaryHsl);
  const accent = parseHsl(accentHsl);
  const dark = mode === "dark";

  const lines: string[] = [
    `--primary: ${primaryHsl};`,
    `--primary-foreground: ${fg};`,
    `--intelligence: ${accentHsl};`,
    `--sidebar-primary: ${primaryHsl};`,
    `--sidebar-primary-foreground: ${fg};`,
    `--sidebar-ring: ${accentHsl};`,
    `--ring: ${accentHsl} / ${dark ? "0.34" : "0.24"};`,
  ];

  // Surfaces tinted from the accent: hover/selected backgrounds and secondary buttons.
  let accentSurface: Hsl | null = null;
  if (accent && (hasCustomAccent || hasCustomPrimary)) {
    accentSurface = dark
      ? { h: accent.h, s: Math.min(accent.s, 45), l: 16 }
      : { h: accent.h, s: Math.min(accent.s, 100), l: 96 };
    const surface = formatHsl(accentSurface);
    lines.push(`--secondary: ${surface};`, `--accent: ${surface};`, `--sidebar-accent: ${surface};`);
    if (dark) {
      lines.push(`--secondary-foreground: ${formatHsl({ h: accent.h, s: 60, l: 92 })};`);
    }
  }

  // Neutral surfaces (page, cards, muted panels, borders, helper text) take a quiet tint from the
  // primary, or from the accent when only that is set, so no Dyrected lime or violet greys remain.
  // Saturation is capped very low on the page and cards: the content area should stay neutral.
  let mutedSurface: Hsl | null = null;
  const neutral = hasCustomPrimary ? primary : hasCustomAccent ? accent : null;
  let pageSurfaces: Hsl[] = BACKGROUNDS[mode];
  if (neutral) {
    if (dark) {
      const page: Hsl = { h: neutral.h, s: Math.min(neutral.s, PAGE_TINT_MAX_SATURATION.dark), l: 4.5 };
      const card: Hsl = { h: neutral.h, s: Math.min(neutral.s, PAGE_TINT_MAX_SATURATION.dark), l: 7.5 };
      const text: Hsl = { h: neutral.h, s: Math.min(neutral.s, 20), l: 95 };
      pageSurfaces = [page, card];
      lines.push(
        `--background: ${formatHsl(page)};`,
        `--card: ${formatHsl(card)};`,
        `--popover: ${formatHsl(card)};`,
        `--foreground: ${formatHsl(text)};`,
        `--card-foreground: ${formatHsl(text)};`,
        `--popover-foreground: ${formatHsl(text)};`,
      );
    } else {
      // Cards and popovers are already white by default; only the page behind them is tinted.
      const page: Hsl = { h: neutral.h, s: Math.min(neutral.s, PAGE_TINT_MAX_SATURATION.light), l: 98.5 };
      pageSurfaces = [page, BACKGROUNDS.light[1]];
      lines.push(`--background: ${formatHsl(page)};`);
    }
    mutedSurface = dark
      ? { h: neutral.h, s: Math.min(neutral.s, 10), l: 13 }
      : { h: neutral.h, s: Math.min(neutral.s, 45), l: 94 };
    const border = dark
      ? { h: neutral.h, s: Math.min(neutral.s, 18), l: 28 }
      : { h: neutral.h, s: Math.min(neutral.s, 30), l: 90 };
    lines.push(
      `--muted: ${formatHsl(mutedSurface)};`,
      `--muted-foreground: ${formatHsl({ h: neutral.h, s: Math.min(neutral.s, 9), l: dark ? 68 : 40 })};`,
      `--border: ${formatHsl(border)};`,
      `--input: ${formatHsl(border)};`,
      `--sidebar-border: ${formatHsl(dark ? { h: neutral.h, s: Math.min(neutral.s, 20), l: 21 } : border)};`,
    );
  }

  // Links and accent text must be readable on the surfaces they sit on, whatever the brand colour.
  const surfaces = [...pageSurfaces, ...(mutedSurface ? [mutedSurface] : []), ...(accentSurface ? [accentSurface] : [])];
  const link = pickLinkColor(
    [input.link ? toRawHsl(input.link) : undefined, accentHsl, primaryHsl],
    surfaces,
    mode,
  );
  lines.push(`--link: ${link};`);
  const onAccent = accent && accentSurface ? formatHsl(makeReadable(accent, [accentSurface], mode)) : link;
  lines.push(`--accent-foreground: ${onAccent};`, `--sidebar-accent-foreground: ${onAccent};`);

  return `${lines.join("\n      ")}${fonts}`;
}

/**
 * Variables for corner radius and density. They do not depend on the theme, so they are emitted
 * once. An unrecognised value is ignored (the admin reports it as a configuration warning).
 */
export function buildShapeTokens(input: Pick<BrandInput, "radius" | "density">): string {
  const radius = input.radius ? parseRadius(input.radius) : null;
  const density = input.density ? parseDensity(input.density) : null;
  return [
    radius ? `--radius: ${radius};` : "",
    density ? `--dy-density: ${density};` : "",
  ].filter(Boolean).join("\n      ");
}

/**
 * Rules that re-theme the sidebar for `branding.sidebar`, one per theme. The sidebar element
 * carries `data-sidebar-style`, and the variables are redefined inside it only.
 */
export function buildSidebarRules(input: BrandInput): string {
  if (!input.sidebar || input.sidebar === "neutral") return "";
  const primary = parseHsl(toRawHsl(input.primary || "#B6FF2E"));
  const accentRaw = input.accent ? toRawHsl(input.accent) : input.primary ? toRawHsl(input.primary) : DEFAULT_ACCENT;
  const accent = parseHsl(accentRaw);
  if (!primary || !accent) return "";
  const light = sidebarTokens(input.sidebar, accent, primary, "light");
  const dark = sidebarTokens(input.sidebar, accent, primary, "dark");
  if (!light || !dark) return "";
  const scope = `[data-sidebar-style="${input.sidebar}"]`;
  return `
        .dy-admin-ui ${scope} { ${light} }
        .dy-admin-ui.dark ${scope},
        .dy-admin-ui[data-theme="dark"] ${scope} { ${dark} }`;
}

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const { schemas } = useDyrected();
  const branding = schemas?.admin?.branding;

  const styleTag = useMemo(() => {
    const input: BrandInput = {
      primary: branding?.primaryColor,
      accent: branding?.accentColor,
      link: branding?.linkColor,
      fontSans: branding?.fontSans,
      fontSerif: branding?.fontSerif,
      sidebar: branding?.sidebar,
      radius: branding?.radius,
      density: branding?.density,
    };

    return (
      <style dangerouslySetInnerHTML={{ __html: `
        .dy-admin-ui { ${buildBrandTokens(input, "light")} ${buildShapeTokens(input)} }
        /* Repeat under the dark selectors so brand colours also apply in dark
           mode. The base stylesheet's \`.dy-admin-ui.dark\` sets its own
           tokens at the same specificity; matching that specificity here (and
           coming later in source order) lets the brand colours win in dark
           mode too. */
        .dy-admin-ui.dark,
        .dy-admin-ui[data-theme="dark"] { ${buildBrandTokens(input, "dark")} }${buildSidebarRules(input)}
      `}} />
    );
  }, [
    branding?.primaryColor,
    branding?.accentColor,
    branding?.linkColor,
    branding?.fontSans,
    branding?.fontSerif,
    branding?.sidebar,
    branding?.radius,
    branding?.density,
  ]);

  return (
    <>
      {styleTag}
      {children}
    </>
  );
}
