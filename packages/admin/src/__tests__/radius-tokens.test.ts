import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// The config is read as text, not imported: importing a file outside src/ would change the root the
// type declarations are emitted from, and move them out of dist/public/.
const configSource = readFileSync(join(__dirname, "../../tailwind.config.ts"), "utf8")
const block = configSource.match(/borderRadius:\s*\{([^}]*)\}/)?.[1] ?? ""
const radius: Record<string, string> = Object.fromEntries(
  [...block.matchAll(/(?:"([^"]+)"|(\w+)):\s*"([^"]+)"/g)].map((m) => [m[1] ?? m[2], m[3]]),
)

describe("corner radius follows admin.branding.radius", () => {
  it("ties every rounded size to the --radius variable", () => {
    expect(Object.keys(radius).sort()).toEqual(["2xl", "3xl", "lg", "md", "sm", "xl"])
    for (const [size, value] of Object.entries(radius)) {
      expect(value, `rounded-${size}`).toContain("var(--radius)")
    }
  })

  it("keeps Tailwind's own sizes at the default radius of 0.5rem", () => {
    // xl 0.75rem, 2xl 1rem and 3xl 1.5rem are Tailwind's defaults, so unbranded installs look the same.
    expect(radius.xl).toBe("calc(var(--radius) * 1.5)")
    expect(radius["2xl"]).toBe("calc(var(--radius) * 2)")
    expect(radius["3xl"]).toBe("calc(var(--radius) * 3)")
  })

  it("has no fixed pixel radii in components, which would ignore the setting", () => {
    const offenders: string[] = []
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const path = join(dir, entry)
        if (statSync(path).isDirectory()) {
          if (entry !== "__tests__" && entry !== "node_modules") walk(path)
        } else if (/\.tsx$/.test(entry) && !/\.test\./.test(entry)) {
          const source = readFileSync(path, "utf8")
          // Hairline radii (1 or 2px) on tiny details are fine; anything larger should use a size.
          for (const match of source.matchAll(/dy-rounded[a-z-]*-\[(\d+(?:\.\d+)?)(px|rem)\]/g)) {
            const px = match[2] === "rem" ? parseFloat(match[1]) * 16 : parseFloat(match[1])
            if (px > 2) offenders.push(`${path}: ${match[0]}`)
          }
        }
      }
    }
    walk(join(__dirname, ".."))
    expect(offenders).toEqual([])
  })
})
