import { describe, expect, it } from "vitest"
import { UNASSIGNED, coerceGroupValue } from "../use-grouped-view-data"

const schema = {
  fields: [
    { name: "status", type: "select" },
    { name: "priority", type: "number" },
    { name: "done", type: "boolean" },
  ],
}

describe("coerceGroupValue", () => {
  it("clears the field when a card is dropped on Unassigned", () => {
    expect(coerceGroupValue(UNASSIGNED, "status", schema)).toBeNull()
    expect(coerceGroupValue(UNASSIGNED, "priority", schema)).toBeNull()
    expect(coerceGroupValue(UNASSIGNED, "done", schema)).toBeNull()
  })

  it("coerces column values back to the field's storage type", () => {
    expect(coerceGroupValue("paid", "status", schema)).toBe("paid")
    expect(coerceGroupValue("3", "priority", schema)).toBe(3)
    expect(coerceGroupValue("true", "done", schema)).toBe(true)
    expect(coerceGroupValue("false", "done", schema)).toBe(false)
  })
})
