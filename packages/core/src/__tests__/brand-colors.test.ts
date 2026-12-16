import { describe, expect, it } from "vitest"
import {
  DENSITY_SCALE,
  RADIUS_PRESETS,
  contrastRatio,
  formatHsl,
  makeReadable,
  parseDensity,
  parseHsl,
  parseRadius,
  pickLinkColor,
  primaryForeground,
  sidebarTokens,
  toRawHsl,
} from "../utils/brand-colors.js"

const WHITE = { h: 0, s: 0, l: 100 }
const NEAR_BLACK = { h: 240, s: 10, l: 4 }

describe("parseHsl", () => {
  it.each([
    ["217 91% 60%", { h: 217, s: 91, l: 60 }],
    ["hsl(217 91% 60%)", { h: 217, s: 91, l: 60 }],
    ["hsl(217, 91%, 60%)", { h: 217, s: 91, l: 60 }],
    ["hsla(217 91% 60% / 0.5)", { h: 217, s: 91, l: 60 }],
    ["  38.5 92% 50%  ", { h: 38.5, s: 92, l: 50 }],
  ])("reads %s", (input, expected) => {
    expect(parseHsl(input)).toEqual(expected)
  })

  it("returns null for anything else", () => {
    for (const bad of ["", "blue", "#fff", "217 91", "not a colour"]) expect(parseHsl(bad)).toBeNull()
  })
})

describe("toRawHsl", () => {
  it("converts hex, named colours and hsl() to a raw triplet", () => {
    expect(toRawHsl("#ffffff")).toBe("0 0% 100%")
    expect(toRawHsl("#fff")).toBe("0 0% 100%")
    expect(toRawHsl("blue")).toBe("217 91% 60%")
    expect(toRawHsl("BLUE")).toBe("217 91% 60%")
    expect(toRawHsl("hsl(240 50% 60%)")).toBe("240 50% 60%")
    expect(toRawHsl("240, 50%, 60%")).toBe("240 50% 60%")
  })

  it("falls back to the default lime when empty and passes unknown values through", () => {
    expect(toRawHsl("")).toBe("81 100% 59%")
    expect(toRawHsl(undefined)).toBe("81 100% 59%")
    expect(toRawHsl("not-a-colour")).toBe("not-a-colour")
    expect(toRawHsl("#12")).toBe("#12")
  })
})

describe("contrastRatio", () => {
  it("matches the WCAG extremes", () => {
    expect(contrastRatio({ h: 0, s: 0, l: 0 }, WHITE)).toBeCloseTo(21, 0)
    expect(contrastRatio(WHITE, WHITE)).toBeCloseTo(1, 5)
  })
})

describe("makeReadable", () => {
  const neonGreen = parseHsl("81 100% 59%")!

  it("leaves a readable colour alone", () => {
    const navy = parseHsl("220 80% 30%")!
    expect(makeReadable(navy, [WHITE], "light")).toEqual(navy)
  })

  it("darkens a neon colour on a light background, keeping its hue and saturation", () => {
    const fixed = makeReadable(neonGreen, [WHITE], "light")
    expect(contrastRatio(fixed, WHITE)).toBeGreaterThanOrEqual(4.5)
    expect(fixed.h).toBe(neonGreen.h)
    expect(fixed.s).toBe(neonGreen.s)
    expect(fixed.l).toBeLessThan(neonGreen.l)
  })

  it("lightens a dark colour on a dark background", () => {
    const navy = parseHsl("225 70% 25%")!
    const fixed = makeReadable(navy, [NEAR_BLACK], "dark")
    expect(contrastRatio(fixed, NEAR_BLACK)).toBeGreaterThanOrEqual(4.5)
    expect(fixed.l).toBeGreaterThan(navy.l)
  })

  it("meets the target against every surface", () => {
    const surfaces = [WHITE, { h: 81, s: 100, l: 94 }]
    const fixed = makeReadable(neonGreen, surfaces, "light")
    for (const surface of surfaces) expect(contrastRatio(fixed, surface)).toBeGreaterThanOrEqual(4.5)
  })
})

describe("pickLinkColor", () => {
  const surfaces = [WHITE]

  it("uses the first candidate that is readable, as it is", () => {
    expect(pickLinkColor(["220 80% 30%", "0 80% 30%"], surfaces, "light")).toBe("220 80% 30%")
  })

  it("moves on to the next candidate when the first is not readable", () => {
    // neon accent fails on white, the dark red primary passes.
    expect(pickLinkColor(["81 100% 59%", "0 80% 30%"], surfaces, "light")).toBe("0 80% 30%")
  })

  it("adjusts the first candidate when none is readable", () => {
    const picked = parseHsl(pickLinkColor(["81 100% 59%", "60 100% 70%"], surfaces, "light"))!
    expect(picked.h).toBe(81)
    expect(contrastRatio(picked, WHITE)).toBeGreaterThanOrEqual(4.5)
  })

  it("skips candidates that are missing or invalid", () => {
    expect(pickLinkColor([undefined, "nonsense", "220 80% 30%"], surfaces, "light")).toBe("220 80% 30%")
  })

  it("falls back to the default when there are no usable candidates", () => {
    expect(pickLinkColor([undefined], surfaces, "light")).toBe("81 100% 59%")
  })

  it("formats the result as a raw triplet", () => {
    expect(formatHsl({ h: 81.04, s: 100, l: 38.96 })).toBe("81 100% 39%")
  })
})

describe("parseRadius / parseDensity", () => {
  it("resolves presets and CSS lengths", () => {
    expect(parseRadius("none")).toBe("0rem")
    expect(parseRadius("LG")).toBe(RADIUS_PRESETS.lg)
    expect(parseRadius("6px")).toBe("6px")
    expect(parseRadius("0.4rem")).toBe("0.4rem")
    expect(parseRadius("0")).toBe("0")
  })

  it("rejects anything that is not a preset or a simple length", () => {
    for (const bad of ["", "big", "10", "10%", "calc(1px)", "1px; color: red", "-4px"]) expect(parseRadius(bad)).toBeNull()
  })

  it("resolves density names", () => {
    expect(parseDensity("compact")).toBe(DENSITY_SCALE.compact)
    expect(parseDensity("Comfortable")).toBe(1)
    expect(parseDensity("spacious")).toBeGreaterThan(1)
    expect(parseDensity("tiny")).toBeNull()
  })
})

describe("primaryForeground", () => {
  const label = (hsl: string) => parseHsl(primaryForeground(hsl))!

  it("uses white whenever it reaches AA contrast", () => {
    expect(primaryForeground("221 83% 30%")).toBe("0 0% 100%")
    expect(primaryForeground("17 88% 40%")).toBe("0 0% 100%") // #c2410c, white is 5.3:1
    expect(primaryForeground("0 72% 45%")).toBe("0 0% 100%")
  })

  it("uses near-black when white would be hard to read", () => {
    expect(primaryForeground("21 90% 48%")).toBe("60 3% 6%") // #ea580c, white is only 3.6:1
    expect(primaryForeground("81 100% 59%")).toBe("60 3% 6%") // the default lime
    expect(primaryForeground("0 0% 95%")).toBe("60 3% 6%")
  })

  it("always picks the more readable of the two when neither reaches 4.5", () => {
    const orange = parseHsl("17 87% 45%")! // #d9480f: white 4.38, near-black 4.36
    const picked = label("17 87% 45%")
    const other = picked.l > 50 ? { h: 60, s: 3, l: 6 } : { h: 0, s: 0, l: 100 }
    expect(contrastRatio(picked, orange)).toBeGreaterThanOrEqual(contrastRatio(other, orange))
  })

  it("is never worse than 4.5:1 where a fully readable choice exists", () => {
    for (const h of [0, 30, 60, 120, 180, 240, 300]) {
      for (const l of [10, 25, 40, 55, 70, 85]) {
        const color = parseHsl(`${h} 80% ${l}%`)!
        const best = Math.max(contrastRatio({ h: 0, s: 0, l: 100 }, color), contrastRatio({ h: 60, s: 3, l: 6 }, color))
        expect(contrastRatio(label(`${h} 80% ${l}%`), color)).toBeCloseTo(best >= 4.5 ? contrastRatio(label(`${h} 80% ${l}%`), color) : best, 5)
        if (best >= 4.5) expect(contrastRatio(label(`${h} 80% ${l}%`), color)).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it("falls back to near-black for a value it cannot read", () => {
    expect(primaryForeground("not a colour")).toBe("60 3% 6%")
  })
})

describe("sidebarTokens", () => {
  const primary = parseHsl("25 95% 53%")!
  const token = (css: string, name: string) => parseHsl(css.match(new RegExp(`${name}:\\s*([^;/]+)`))![1])!
  const accents = ["259 100% 62%", "81 100% 59%", "60 100% 50%", "220 80% 20%", "0 0% 100%", "0 0% 0%", "142 76% 36%", "25 95% 53%"]

  it("leaves the neutral sidebar alone", () => {
    expect(sidebarTokens(undefined, parseHsl(accents[0])!, primary, "light")).toBeNull()
    expect(sidebarTokens("neutral", parseHsl(accents[0])!, primary, "light")).toBeNull()
  })

  it.each(accents.flatMap((a) => (["light", "dark"] as const).map((m) => [a, m] as const)))(
    "keeps text readable on a brand sidebar for accent %s in %s mode",
    (accent, mode) => {
      const css = sidebarTokens("brand", parseHsl(accent)!, primary, mode)!
      const bg = token(css, "--card")
      expect(contrastRatio(token(css, "--foreground"), bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(token(css, "--muted-foreground"), bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(token(css, "--accent-foreground"), token(css, "--accent"))).toBeGreaterThanOrEqual(4.5)
    },
  )

  it("keeps the accent's hue on the brand sidebar", () => {
    const css = sidebarTokens("brand", parseHsl("259 100% 62%")!, primary, "light")!
    expect(token(css, "--card").h).toBe(259)
  })

  it("uses a deep tone, not the raw accent, in dark mode", () => {
    const css = sidebarTokens("brand", parseHsl("259 100% 62%")!, primary, "dark")!
    expect(token(css, "--card").l).toBeLessThan(20)
  })

  it("keeps the primary on the active item when it stands apart from the sidebar", () => {
    const css = sidebarTokens("brand", parseHsl("220 80% 20%")!, primary, "light")!
    expect(css).not.toContain("--primary:")
  })

  it("gives the active item the text colour when primary and accent are the same colour", () => {
    const same = parseHsl("259 100% 62%")!
    const css = sidebarTokens("brand", same, same, "light")!
    expect(token(css, "--primary")).toEqual(token(css, "--foreground"))
    expect(contrastRatio(token(css, "--primary"), token(css, "--primary-foreground"))).toBeGreaterThanOrEqual(4.5)
  })

  it("builds a pale tint for the tinted style without changing text colours", () => {
    const light = sidebarTokens("tinted", parseHsl("259 100% 62%")!, primary, "light")!
    const dark = sidebarTokens("tinted", parseHsl("259 100% 62%")!, primary, "dark")!
    expect(token(light, "--card").l).toBeGreaterThan(90)
    expect(token(dark, "--card").l).toBeLessThan(15)
    expect(light).not.toContain("--foreground")
    expect(token(light, "--card").h).toBe(259)
  })
})
