import { describe, expect, it } from "vitest"
import { collectBrandingDiagnostics } from "../utils/brand-diagnostics.js"
import { collectConfigDiagnostics } from "../utils/declarative-hooks.js"

const paths = (branding: Record<string, unknown>) => collectBrandingDiagnostics({ branding } as any).map((d) => d.path)

describe("collectBrandingDiagnostics", () => {
  it("reports nothing for no branding or a healthy palette", () => {
    expect(collectBrandingDiagnostics(undefined)).toEqual([])
    expect(collectBrandingDiagnostics({})).toEqual([])
    expect(paths({ primaryColor: "#2563eb", accentColor: "#f97316", radius: "lg", density: "compact", sidebar: "brand" })).toEqual([])
  })

  it("does not nag about neon colours, which the admin makes legible by itself", () => {
    expect(paths({ primaryColor: "#b6ff2e", accentColor: "#00ff00", linkColor: "#ccff66" })).toEqual([])
  })

  it("flags colours it cannot read", () => {
    const issues = collectBrandingDiagnostics({ branding: { primaryColor: "bluee", accentColor: "#12", linkColor: "nope" } } as any)
    expect(issues.map((i) => i.path).sort()).toEqual(["admin.branding.accentColor", "admin.branding.linkColor", "admin.branding.primaryColor"])
    expect(issues[0].message).toContain("hex")
  })

  it("does not flag bright or mid-tone primaries, since the label colour is chosen to be readable", () => {
    expect(paths({ primaryColor: "hsl(200 100% 54%)" })).toEqual([])
    expect(paths({ primaryColor: "#ea580c" })).toEqual([])
  })

  it("flags a primary that blends into the page background, per theme", () => {
    const light = collectBrandingDiagnostics({ branding: { primaryColor: "#ffffff" } } as any)
    expect(light.some((i) => i.message.includes("light mode"))).toBe(true)
    const dark = collectBrandingDiagnostics({ branding: { primaryColor: "#0a0a0f" } } as any)
    expect(dark.some((i) => i.message.includes("dark mode"))).toBe(true)
  })

  it("flags unknown shape and sidebar values", () => {
    expect(paths({ radius: "huge", density: "tiny", sidebar: "rainbow" }).sort()).toEqual([
      "admin.branding.density",
      "admin.branding.radius",
      "admin.branding.sidebar",
    ])
  })
})

describe("collectConfigDiagnostics", () => {
  it("includes branding problems as warnings, not errors", () => {
    const diagnostics = collectConfigDiagnostics({ collections: [], admin: { branding: { radius: "huge" } } } as any)
    expect(diagnostics).toHaveLength(1)
    expect(diagnostics[0]).toMatchObject({ severity: "warning", source: "branding", path: "admin.branding.radius", expression: "huge" })
  })

  it("adds nothing when branding is fine", () => {
    expect(collectConfigDiagnostics({ collections: [], admin: { branding: { primaryColor: "#2563eb" } } } as any)).toEqual([])
  })
})
