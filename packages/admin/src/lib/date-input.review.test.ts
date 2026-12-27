import { describe, expect, it } from "vitest"

import { readDate } from "./date-input"
import { buildDraftLiveComparison } from "./draft-live-compare"

describe("readDate", () => {
  it("does not roll an impossible date into the next month", () => {
    expect(readDate("31 Feb 2026")).toBeUndefined()
    expect(readDate("2026-02-31")).toBeUndefined()
    expect(readDate("26 Dec 26")).toBeUndefined()
    expect(readDate("2026-12-26")?.getDate()).toBe(26)
    expect(readDate("2026-12-25T23:00:00.000Z")).toBeDefined()
    expect(readDate("2026-12-26 10:00:00")).toBeDefined()
  })
})

describe("live page paths", () => {
  const fields = [{ name: "sections", type: "blocks", blocks: [{ slug: "hero", fields: [{ name: "heading", type: "text" }] }] }]
  const hero = (id: string, heading: string) => ({ id, blockType: "hero", heading })

  it("points at where a moved section sits on the live page, and leaves new ones out", () => {
    const { cards } = buildDraftLiveComparison({
      fields: fields as never,
      draft: { sections: [hero("new", "Fresh"), hero("a", "Changed")] },
      live: { sections: [hero("a", "Original")] },
    })
    expect(cards.find((card) => card.path === "sections.0")?.livePath).toBeNull()
    expect(cards.find((card) => card.path === "sections.1.heading")?.livePath).toBe("sections.0.heading")
  })
})

