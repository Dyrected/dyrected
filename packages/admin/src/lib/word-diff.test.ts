import { describe, expect, it } from "vitest"
import { mergeWords } from "./word-diff"

const of = (before: string, after: string, type: "removed" | "added") =>
  mergeWords(before, after).filter((part) => part.type === type).map((part) => part.text)

describe("mergeWords", () => {
  it("marks only the words that differ", () => {
    expect(of("The first loaves are ready.", "The first loaves are ready at 6:30.", "removed")).toEqual(["ready."])
    expect(of("The first loaves are ready.", "The first loaves are ready at 6:30.", "added")).toEqual(["ready at 6:30."])
  })

  it("keeps a rewritten phrase together", () => {
    expect(mergeWords("Why we bake at 4am", "Why we bake before dawn")).toEqual([
      { text: "Why we bake ", type: "same" },
      { text: "at 4am", type: "removed" },
      { text: "before dawn", type: "added" },
    ])
  })

  it("marks nothing when the text is the same", () => {
    expect(mergeWords("Same words", "Same words")).toEqual([{ text: "Same words", type: "same" }])
  })
})
