import { describe, expect, it } from "vitest"
import { contrastRatio, parseHsl } from "@dyrected/core"
import { PAGE_TINT_MAX_SATURATION, buildBrandTokens, buildShapeTokens, buildSidebarRules } from "../branding-provider"

const LIGHT_BG = { h: 77.14, s: 100, l: 98.97 }
const DARK_BG = { h: 240, s: 10, l: 4 }

function token(css: string, name: string): string | undefined {
  return css.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim()
}
const hsl = (css: string, name: string) => parseHsl(token(css, name)!)!

describe("buildBrandTokens", () => {
  it("emits only fonts when no colours are configured, leaving the stylesheet defaults alone", () => {
    const css = buildBrandTokens({ fontSans: "Inter" }, "light")
    expect(css).toContain("--font-sans: Inter;")
    expect(css).not.toContain("--primary")
    expect(css).not.toContain("--link")
  })

  it("uses the configured primary and accent", () => {
    const css = buildBrandTokens({ primary: "#2563eb", accent: "#f97316" }, "light")
    expect(token(css, "--primary")).toBe("221 83% 53%")
    expect(token(css, "--intelligence")).toBe("25 95% 53%")
  })

  it("reuses a lone primary as the accent", () => {
    const css = buildBrandTokens({ primary: "#2563eb" }, "light")
    expect(token(css, "--intelligence")).toBe(token(css, "--primary"))
  })

  it("re-tints the surfaces that used to be violet and lime, in both themes", () => {
    for (const mode of ["light", "dark"] as const) {
      const css = buildBrandTokens({ primary: "#2563eb", accent: "#f97316" }, mode)
      // Hover and selected surfaces follow the accent hue (orange), not violet.
      for (const name of ["--secondary", "--accent", "--sidebar-accent"]) {
        expect(hsl(css, name).h).toBeCloseTo(25, 0)
      }
      // Muted panels and borders follow the primary hue (blue), not lime or violet.
      for (const name of ["--muted", "--border", "--input", "--muted-foreground", "--sidebar-border"]) {
        expect(hsl(css, name).h).toBeCloseTo(221, 0)
      }
      expect(css).not.toMatch(/259 |262 |256 /)
    }
  })

  it("keeps tinted surfaces light in light mode and dark in dark mode", () => {
    const light = buildBrandTokens({ primary: "#2563eb" }, "light")
    const dark = buildBrandTokens({ primary: "#2563eb" }, "dark")
    expect(hsl(light, "--muted").l).toBeGreaterThan(90)
    expect(hsl(dark, "--muted").l).toBeLessThan(20)
    expect(hsl(light, "--border").l).toBeGreaterThan(hsl(dark, "--border").l)
  })

  it("keeps a strong primary from flooding the surfaces with colour", () => {
    const css = buildBrandTokens({ primary: "#00ff00" }, "light")
    expect(hsl(css, "--border").s).toBeLessThanOrEqual(30)
    expect(hsl(css, "--muted-foreground").s).toBeLessThanOrEqual(9)
  })

  it("takes the neutral surfaces from the accent when only the accent is set, so no Dyrected grey remains", () => {
    const css = buildBrandTokens({ accent: "#f97316" }, "light")
    expect(hsl(css, "--accent").h).toBeCloseTo(25, 0)
    for (const name of ["--muted", "--border", "--input"]) expect(hsl(css, name).h).toBeCloseTo(25, 0)
    for (const name of ["--secondary", "--sidebar-accent", "--muted-foreground", "--sidebar-border"]) {
      expect(hsl(css, name).h).toBeCloseTo(25, 0)
    }
  })

  describe("page, cards and text", () => {
    it("gives the page a faint tint of the primary hue in light mode and leaves the white cards alone", () => {
      const css = buildBrandTokens({ primary: "#2563eb" }, "light")
      const page = hsl(css, "--background")
      expect(page.h).toBeCloseTo(221, 0)
      expect(page.s).toBeLessThanOrEqual(PAGE_TINT_MAX_SATURATION.light)
      expect(page.l).toBeGreaterThan(98)
      expect(token(css, "--card")).toBeUndefined()
      expect(token(css, "--popover")).toBeUndefined()
    })

    it("tints the dark page, cards, popovers and text with the same hue", () => {
      const css = buildBrandTokens({ primary: "#2563eb" }, "dark")
      for (const name of ["--background", "--card", "--popover"]) {
        const surface = hsl(css, name)
        expect(surface.h, name).toBeCloseTo(221, 0)
        expect(surface.s, name).toBeLessThanOrEqual(PAGE_TINT_MAX_SATURATION.dark)
        expect(surface.l, name).toBeLessThan(10)
      }
      expect(hsl(css, "--foreground").h).toBeCloseTo(221, 0)
      expect(token(css, "--card-foreground")).toBe(token(css, "--foreground"))
      expect(token(css, "--popover-foreground")).toBe(token(css, "--foreground"))
    })

    it("keeps the tint very faint even for a vivid brand colour", () => {
      for (const mode of ["light", "dark"] as const) {
        const css = buildBrandTokens({ primary: "#00ff00" }, mode)
        expect(hsl(css, "--background").s).toBeLessThanOrEqual(PAGE_TINT_MAX_SATURATION[mode])
      }
    })

    it("keeps text on the tinted page easy to read", () => {
      for (const mode of ["light", "dark"] as const) {
        const css = buildBrandTokens({ primary: "#2563eb" }, mode)
        const text = mode === "dark" ? hsl(css, "--foreground") : { h: 60, s: 3, l: 6 }
        expect(contrastRatio(text, hsl(css, "--background"))).toBeGreaterThan(12)
      }
    })

    it("takes the tint from the accent when only the accent is set", () => {
      const css = buildBrandTokens({ accent: "#f97316" }, "dark")
      expect(hsl(css, "--background").h).toBeCloseTo(25, 0)
    })

    it("changes nothing when no colours are configured", () => {
      for (const mode of ["light", "dark"] as const) {
        const css = buildBrandTokens({ fontSans: "Inter" }, mode)
        for (const name of ["--background", "--card", "--foreground"]) expect(token(css, name)).toBeUndefined()
      }
    })

    it("judges link legibility against the tinted page, not the default one", () => {
      const css = buildBrandTokens({ primary: "#b6ff2e" }, "light")
      expect(contrastRatio(hsl(css, "--link"), hsl(css, "--background"))).toBeGreaterThanOrEqual(4.5)
    })
  })

  describe("link colour", () => {
    it("uses the accent when it is readable", () => {
      const css = buildBrandTokens({ primary: "#00ff00", accent: "#1d4ed8" }, "light")
      expect(token(css, "--link")).toBe(token(css, "--intelligence"))
    })

    it("falls back to the primary when the accent is not readable", () => {
      // Neon green accent fails on a light background; the deep red primary passes.
      const css = buildBrandTokens({ primary: "#8b0000", accent: "#00ff00" }, "light")
      expect(token(css, "--link")).toBe(token(css, "--primary"))
    })

    it("darkens a neon brand colour on light backgrounds so links stay legible", () => {
      const css = buildBrandTokens({ primary: "#b6ff2e" }, "light")
      const link = hsl(css, "--link")
      expect(contrastRatio(link, LIGHT_BG)).toBeGreaterThanOrEqual(4.5)
      expect(link.h).toBeCloseTo(hsl(css, "--primary").h, 0)
    })

    it("keeps the neon colour as it is on dark backgrounds, where it reads well", () => {
      const css = buildBrandTokens({ primary: "#b6ff2e" }, "dark")
      expect(token(css, "--link")).toBe(token(css, "--primary"))
      expect(contrastRatio(hsl(css, "--link"), DARK_BG)).toBeGreaterThanOrEqual(4.5)
    })

    it("lightens a dark brand colour on dark backgrounds", () => {
      const css = buildBrandTokens({ primary: "#1e3a8a" }, "dark")
      expect(contrastRatio(hsl(css, "--link"), DARK_BG)).toBeGreaterThanOrEqual(4.5)
    })

    it("honours an explicit link colour when it is readable, and corrects it when it is not", () => {
      expect(token(buildBrandTokens({ primary: "#b6ff2e", link: "#0057d9" }, "light"), "--link")).toBe("216 100% 43%")
      const corrected = hsl(buildBrandTokens({ primary: "#b6ff2e", link: "#ccff66" }, "light"), "--link")
      expect(contrastRatio(corrected, LIGHT_BG)).toBeGreaterThanOrEqual(4.5)
    })

    it("keeps text on accent surfaces readable too", () => {
      const css = buildBrandTokens({ primary: "#00ff00", accent: "#00ff00" }, "light")
      expect(contrastRatio(hsl(css, "--accent-foreground"), hsl(css, "--accent"))).toBeGreaterThanOrEqual(4.5)
      expect(token(css, "--sidebar-accent-foreground")).toBe(token(css, "--accent-foreground"))
    })
  })

  it("accepts hsl() colours, which previously produced an invalid variable", () => {
    const css = buildBrandTokens({ primary: "hsl(240 50% 60%)" }, "light")
    expect(token(css, "--primary")).toBe("240 50% 60%")
  })
})

describe("buildShapeTokens", () => {
  it("emits nothing when no shape options are set", () => {
    expect(buildShapeTokens({})).toBe("")
  })

  it("maps radius presets and lengths", () => {
    expect(buildShapeTokens({ radius: "lg" })).toContain("--radius: 0.75rem;")
    expect(buildShapeTokens({ radius: "none" })).toContain("--radius: 0rem;")
    expect(buildShapeTokens({ radius: "6px" })).toContain("--radius: 6px;")
  })

  it("maps density names to a spacing multiplier", () => {
    expect(buildShapeTokens({ density: "compact" })).toContain("--dy-density: 0.85;")
    expect(buildShapeTokens({ density: "spacious" })).toContain("--dy-density: 1.15;")
    expect(buildShapeTokens({ density: "comfortable" })).toContain("--dy-density: 1;")
  })

  it("ignores values it does not understand, so injected CSS never reaches the page", () => {
    expect(buildShapeTokens({ radius: "1px; background: red", density: "tiny" })).toBe("")
  })
})

describe("buildSidebarRules", () => {
  it("emits nothing for the neutral sidebar, or an unset or unknown style", () => {
    expect(buildSidebarRules({})).toBe("")
    expect(buildSidebarRules({ sidebar: "neutral" })).toBe("")
    expect(buildSidebarRules({ sidebar: "rainbow" as never })).toBe("")
  })

  it("scopes a brand sidebar to the sidebar element, in both themes", () => {
    const css = buildSidebarRules({ primary: "#f97316", accent: "#1d4ed8", sidebar: "brand" })
    expect(css).toContain('.dy-admin-ui [data-sidebar-style="brand"] {')
    expect(css).toContain('.dy-admin-ui.dark [data-sidebar-style="brand"]')
    expect(css).toContain('.dy-admin-ui[data-theme="dark"] [data-sidebar-style="brand"]')
  })

  it("builds the sidebar from the accent, and from the primary when there is no accent", () => {
    const fromAccent = buildSidebarRules({ primary: "#f97316", accent: "#1d4ed8", sidebar: "brand" })
    expect(hsl(fromAccent, "--card").h).toBeCloseTo(224, 0)
    const fromPrimary = buildSidebarRules({ primary: "#1d4ed8", sidebar: "brand" })
    expect(hsl(fromPrimary, "--card").h).toBeCloseTo(224, 0)
  })

  it("works with no brand colours at all, using the default accent", () => {
    expect(buildSidebarRules({ sidebar: "brand" })).toContain("--card:")
  })

  it("supports the tinted style", () => {
    const css = buildSidebarRules({ accent: "#1d4ed8", sidebar: "tinted" })
    expect(css).toContain('[data-sidebar-style="tinted"]')
    expect(css).not.toContain("--foreground")
  })
})

