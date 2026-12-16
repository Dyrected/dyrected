/**
 * Colour maths for the admin's brand tokens.
 *
 * Everything here works on raw HSL triplets such as `"38 92% 50%"`, the form the admin's CSS
 * variables use (`hsl(var(--primary))`).
 */

export interface Hsl {
  h: number
  s: number
  l: number
}

const NAMED_COLORS: Record<string, string> = {
  amber: "38 92% 50%",
  lime: "81 100% 59%",
  violet: "259 100% 62%",
  green: "142 76% 36%",
  blue: "217 91% 60%",
  red: "0 84% 60%",
  purple: "262 83% 58%",
  orange: "24 95% 53%",
}

/** Signal lime, the admin's default primary. */
const DEFAULT_COLOR = "81 100% 59%"

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Parses `"217 91% 60%"`, `"hsl(217 91% 60%)"` or the comma form into numbers. */
export function parseHsl(value: string): Hsl | null {
  const match = value
    .trim()
    .replace(/^hsla?\(/i, "")
    .replace(/\)$/, "")
    .replace(/\s*\/.*$/, "")
    .replace(/,/g, " ")
    .match(/^\s*(-?\d+(?:\.\d+)?)(?:deg)?\s+(\d+(?:\.\d+)?)%?\s+(\d+(?:\.\d+)?)%?\s*$/)
  if (!match) return null
  return { h: ((parseFloat(match[1]) % 360) + 360) % 360, s: clamp(parseFloat(match[2]), 0, 100), l: clamp(parseFloat(match[3]), 0, 100) }
}

export function formatHsl({ h, s, l }: Hsl): string {
  const round = (n: number) => Math.round(n * 10) / 10
  return `${round(h)} ${round(s)}% ${round(l)}%`
}

function hexToHsl(hex: string): Hsl | null {
  const body = hex.slice(1)
  const full = body.length === 3 ? body.replace(/./g, (c) => c + c) : body
  if (!/^[0-9a-f]{6}$/i.test(full)) return null
  const r = parseInt(full.slice(0, 2), 16) / 255
  const g = parseInt(full.slice(2, 4), 16) / 255
  const b = parseInt(full.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h /= 6
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) }
}

/**
 * Converts a configured colour (hex, named colour, `hsl(...)` or a raw triplet) to the raw HSL
 * triplet the CSS variables expect. Returns the default lime for an empty value, and passes an
 * unrecognised value through unchanged so the host can see what it typed.
 */
export function toRawHsl(color: string | undefined): string {
  if (!color) return DEFAULT_COLOR
  if (color.startsWith("#")) {
    const parsed = hexToHsl(color)
    return parsed ? formatHsl(parsed) : color
  }
  const named = NAMED_COLORS[color.toLowerCase()]
  if (named) return named
  const parsed = parseHsl(color)
  return parsed ? formatHsl(parsed) : color
}

function hslToRgb({ h, s, l }: Hsl): [number, number, number] {
  const sat = s / 100
  const light = l / 100
  const k = (n: number) => (n + h / 30) % 12
  const a = sat * Math.min(light, 1 - light)
  const f = (n: number) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [f(0), f(8), f(4)]
}

/** Straight-line distance between two colours in RGB, from 0 (identical) to about 441 (black and white). */
export function colorDistance(a: Hsl, b: Hsl): number {
  const [ar, ag, ab] = hslToRgb(a)
  const [br, bg, bb] = hslToRgb(b)
  return Math.sqrt((ar - br) ** 2 + (ag - bg) ** 2 + (ab - bb) ** 2) * 255
}

/** WCAG relative luminance of a colour. */
export function luminance(color: Hsl): number {
  const [r, g, b] = hslToRgb(color).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio between two colours, from 1 (identical) to 21 (black on white). */
export function contrastRatio(a: Hsl, b: Hsl): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** Lowest contrast of `color` against any of `surfaces`. */
function worstContrast(color: Hsl, surfaces: Hsl[]): number {
  return Math.min(...surfaces.map((surface) => contrastRatio(color, surface)))
}

/**
 * Returns `color` unchanged if it is readable as text on every surface, otherwise the nearest
 * colour with the same hue and saturation that is. Lightness moves away from the surfaces
 * (darker on light backgrounds, lighter on dark ones), so a neon green becomes a deeper green
 * rather than a different colour.
 *
 * @param minContrast WCAG ratio to reach. 4.5 is the AA standard for body text.
 */
export function makeReadable(color: Hsl, surfaces: Hsl[], mode: "light" | "dark", minContrast = 4.5): Hsl {
  if (worstContrast(color, surfaces) >= minContrast) return color
  const step = mode === "light" ? -1 : 1
  let candidate = { ...color }
  for (let i = 0; i < 100; i++) {
    candidate = { ...candidate, l: clamp(candidate.l + step, 0, 100) }
    if (worstContrast(candidate, surfaces) >= minContrast) return candidate
    if (candidate.l === 0 || candidate.l === 100) break
  }
  return candidate
}

/**
 * Picks the colour for links and accent text.
 *
 * `preferred` (an explicit `linkColor`), then the accent, then the primary are tried in turn,
 * and the first one that is readable on every surface is used as it is. If none is readable, the
 * first candidate is adjusted until it is (see {@link makeReadable}), so the result is always
 * legible and keeps the brand's hue.
 */
export function pickLinkColor(
  candidates: Array<string | undefined>,
  surfaces: Hsl[],
  mode: "light" | "dark",
): string {
  const parsed = candidates.map((c) => (c ? parseHsl(c) : null)).filter((c): c is Hsl => c !== null)
  if (parsed.length === 0) return DEFAULT_COLOR
  const readable = parsed.find((c) => worstContrast(c, surfaces) >= 4.5)
  return formatHsl(readable ?? makeReadable(parsed[0], surfaces, mode))
}

// ─── Shape: corner radius and density ─────────────────────────────────────────

/** Named corner-radius presets for `admin.branding.radius`. */
export const RADIUS_PRESETS = { none: "0rem", sm: "0.25rem", md: "0.5rem", lg: "0.75rem", xl: "1rem" } as const

/** Spacing multipliers for `admin.branding.density`. */
export const DENSITY_SCALE = { compact: 0.85, comfortable: 1, spacious: 1.15 } as const

/**
 * Resolves `branding.radius` to a CSS length. Accepts a preset name or a length such as `6px`,
 * `0.4rem` or `0`. Returns `null` for anything else, so callers can ignore it and warn.
 */
export function parseRadius(value: string): string | null {
  const key = value.trim().toLowerCase()
  if (key in RADIUS_PRESETS) return RADIUS_PRESETS[key as keyof typeof RADIUS_PRESETS]
  return /^(0|\d*\.?\d+(px|rem|em))$/.test(key) ? key : null
}

/** Resolves `branding.density` to its spacing multiplier, or `null` if it is not a known value. */
export function parseDensity(value: string): number | null {
  const key = value.trim().toLowerCase()
  return key in DENSITY_SCALE ? DENSITY_SCALE[key as keyof typeof DENSITY_SCALE] : null
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

export type SidebarStyle = "neutral" | "tinted" | "brand"

const WHITE: Hsl = { h: 0, s: 0, l: 100 }
const NEAR_BLACK: Hsl = { h: 60, s: 3, l: 6 }

const shifted = (color: Hsl, amount: number): Hsl => ({ ...color, l: clamp(color.l + amount, 0, 100) })

/** Whether white or near-black text reads better on `background`, and the best ratio reached. */
function bestForeground(background: Hsl): { foreground: Hsl; ratio: number } {
  const white = contrastRatio(WHITE, background)
  const black = contrastRatio(NEAR_BLACK, background)
  return white >= black ? { foreground: WHITE, ratio: white } : { foreground: NEAR_BLACK, ratio: black }
}

/**
 * CSS variable declarations that re-theme the sidebar subtree, or `null` for the neutral style.
 *
 * The sidebar paints itself with the generic card, foreground, muted, accent and border
 * variables, so remapping them inside the sidebar re-colours everything in it, including the
 * navigation customizer, without touching the page.
 *
 * - `brand`: the accent becomes the background. Text is white or near-black, whichever reads
 *   better, and the background's lightness is nudged just enough to reach 4.5:1. In dark mode a
 *   deep tone of the accent hue is used so the sidebar does not glare. The active item keeps the
 *   primary colour; if that is too close to the background to see (single-colour brands) it takes
 *   the text colour instead.
 * - `tinted`: a pale tint of the accent with normal text colours.
 */
export function sidebarTokens(
  style: SidebarStyle | undefined,
  accent: Hsl,
  primary: Hsl,
  mode: "light" | "dark",
): string | null {
  if (style !== "tinted" && style !== "brand") return null
  const dark = mode === "dark"

  if (style === "tinted") {
    const base: Hsl = dark ? { h: accent.h, s: Math.min(accent.s, 40), l: 10 } : { h: accent.h, s: Math.min(accent.s, 60), l: 96 }
    const lift = dark ? 6 : -5
    const edge = dark ? 12 : -10
    return [
      `--card: ${formatHsl(base)};`,
      `--background: ${formatHsl(base)};`,
      `--muted: ${formatHsl(shifted(base, lift))};`,
      `--accent: ${formatHsl(shifted(base, lift))};`,
      `--secondary: ${formatHsl(shifted(base, lift))};`,
      `--border: ${formatHsl(shifted(base, edge))};`,
      `--input: ${formatHsl(shifted(base, edge))};`,
    ].join("\n      ")
  }

  let background: Hsl
  let foreground: Hsl
  if (dark) {
    background = { h: accent.h, s: Math.min(accent.s, 55), l: 14 }
    foreground = { h: accent.h, s: 25, l: 94 }
  } else {
    background = accent
    const best = bestForeground(background)
    foreground = best.foreground
    // Nudge the background away from the text colour until the text reads on it and on the
    // lighter or darker surface used for hover and active rows.
    const step = foreground === WHITE ? -1 : 1
    const sign = foreground === WHITE ? 1 : -1
    const worst = () =>
      Math.min(contrastRatio(foreground, background), contrastRatio(foreground, shifted(background, sign * 9)))
    for (let i = 0; i < 100 && worst() < 4.5; i++) background = shifted(background, step)
  }

  const lightText = foreground.l > 50
  const sign = lightText ? 1 : -1
  const soft = makeReadable(
    { h: background.h, s: Math.min(background.s, 25), l: lightText ? 82 : 28 },
    [background, shifted(background, sign * 9)],
    lightText ? "dark" : "light",
  )
  const subtle = formatHsl(shifted(background, sign * 9))
  const edge = formatHsl(shifted(background, sign * 14))
  const fg = formatHsl(foreground)
  const bg = formatHsl(background)

  const lines = [
    `--card: ${bg};`,
    `--background: ${bg};`,
    `--card-foreground: ${fg};`,
    `--foreground: ${fg};`,
    `--muted: ${subtle};`,
    `--muted-foreground: ${formatHsl(soft)};`,
    `--accent: ${subtle};`,
    `--secondary: ${subtle};`,
    `--accent-foreground: ${fg};`,
    `--secondary-foreground: ${fg};`,
    `--border: ${edge};`,
    `--input: ${edge};`,
    `--link: ${fg};`,
    `--intelligence: ${fg};`,
    `--ring: ${fg} / 0.4;`,
  ]
  // The active item is filled with the primary colour. Where that blends into the sidebar, fall
  // back to the text colour so the current page is still obvious.
  if (contrastRatio(primary, background) < 1.8) {
    lines.push(`--primary: ${fg};`, `--primary-foreground: ${bg};`)
  }
  return lines.join("\n      ")
}

// ─── Text on the primary colour ───────────────────────────────────────────────

/**
 * The text colour for content drawn on the primary colour (button labels, the active nav item).
 *
 * White is preferred, because it is what people expect on a brand colour, and it is used whenever
 * it reaches the 4.5:1 contrast that WCAG AA asks of small text. Otherwise whichever of white and
 * near-black reads better is used, so a bright orange or lime gets dark text instead of a label
 * that is hard to read.
 */
export function primaryForeground(hsl: string): string {
  const color = parseHsl(hsl)
  if (!color) return formatHsl(NEAR_BLACK)
  const white = contrastRatio(WHITE, color)
  if (white >= 4.5) return formatHsl(WHITE)
  return white >= contrastRatio(NEAR_BLACK, color) ? formatHsl(WHITE) : formatHsl(NEAR_BLACK)
}
