import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

// Controls that reveal on hover must stay reachable without one: hide them behind `can-hover:`.
const SRC = path.resolve(__dirname, "..")
const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((file) => file.endsWith(".tsx"))

// The vendored event calendar, and a sidebar primitive the admin does not render.
const EXEMPT = ["components/reui/", "components/ui/sidebar.tsx"]

// Lines that only decorate (a hover tint, a sparkle, a coordinates readout): nothing to reach.
const DECORATIVE = ["dy-bg-primary/5 dy-opacity-0", "<Sparkles", "dy-text-[10px] dy-text-white"]

const source = (file: string) =>
  readFileSync(path.join(SRC, file), "utf8")
    .split("\n")
    .filter((line) => !DECORATIVE.some((mark) => line.includes(mark)))
    .join("\n")

describe("hover-revealed controls", () => {
  it.each([
    ["use a variant Tailwind compiles", /dy-group-hover[^\s"'`]*:dy-opacity-100/],
    ["are only hidden where the pointer can hover", /(?<![\w-]:)\bdy-opacity-0(?=[^"'`\n]*(?<![\w-]:)group-hover[^\s"'`]*:dy-opacity-100)/],
  ])("%s", (_name, pattern) => {
    const offenders = files.filter(
      (file) => !EXEMPT.some((prefix) => file.startsWith(prefix)) && pattern.test(source(file)),
    )
    expect(offenders).toEqual([])
  })
})
