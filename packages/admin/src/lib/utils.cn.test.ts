import { describe, expect, it } from "vitest"
import { cn } from "./utils"

describe("cn", () => {
  it("lets a later class win, with or without a variant", () => {
    expect(cn("dy-h-8", "dy-h-9")).toBe("dy-h-9")
    expect(cn("dy-w-3/4 sm:dy-max-w-sm", "sm:dy-max-w-[100vw]")).toBe("dy-w-3/4 sm:dy-max-w-[100vw]")
    expect(cn("hover:dy-bg-muted", "hover:dy-bg-card")).toBe("hover:dy-bg-card")
    expect(cn("[@media(pointer:coarse)]:dy-min-h-9", "[@media(pointer:coarse)]:dy-min-h-11")).toBe("[@media(pointer:coarse)]:dy-min-h-11")
  })

  it("keeps classes it doesn't need to change exactly as written", () => {
    const classes = "-dy-my-1 dy--mb-px sm:hover:dy-underline data-[state=open]:dy-bg-card [&>button]:dy-hidden can-hover:dy-text-sm toaster"
    expect(cn(classes)).toBe(classes)
  })
})
