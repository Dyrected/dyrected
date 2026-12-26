import { describe, expect, it } from "vitest"
import { diffWords } from "./word-diff"

const changed = (parts: ReturnType<typeof diffWords>["after"]) => parts.filter((part) => part.changed).map((part) => part.text)

describe("diffWords", () => {
  it("marks only the words that differ", () => {
    const diff = diffWords("The first loaves are ready.", "The first loaves are ready at 6:30.")
    expect(changed(diff.before)).toEqual(["ready."])
    expect(changed(diff.after)).toEqual(["ready at 6:30."])
  })

  it("keeps the whole text on each side", () => {
    const diff = diffWords("Fresh bread daily", "Warm bread every day")
    expect(diff.before.map((part) => part.text).join("")).toBe("Fresh bread daily")
    expect(diff.after.map((part) => part.text).join("")).toBe("Warm bread every day")
  })

  it("marks nothing when the text is the same", () => {
    expect(changed(diffWords("Same words", "Same words").after)).toEqual([])
  })
})
