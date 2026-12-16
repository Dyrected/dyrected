import { describe, expect, it } from "vitest"
import { resolveEventTitle } from "../calendar-utils"

describe("resolveEventTitle", () => {
  it("prefers the collection's useAsTitle field", () => {
    const doc = { guestName: "Ada Obi", title: "Tasting", name: "ignored" }
    expect(resolveEventTitle(doc, "guestName", "title")).toBe("Ada Obi")
  })

  it("falls back to the calendar's title field, then title, then name", () => {
    expect(resolveEventTitle({ label: "Chip", title: "T" }, undefined, "label")).toBe("Chip")
    expect(resolveEventTitle({ title: "T", name: "N" }, "missing", undefined)).toBe("T")
    expect(resolveEventTitle({ name: "N" }, undefined, undefined)).toBe("N")
  })

  it("skips empty and non-text values", () => {
    expect(resolveEventTitle({ guestName: "  ", ref: 42 }, "guestName", "ref")).toBe("42")
    expect(resolveEventTitle({ guestName: { id: "x" } }, "guestName", undefined)).toBe("Event Details")
  })
})
