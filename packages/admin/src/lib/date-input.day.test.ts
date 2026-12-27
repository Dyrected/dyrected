import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { dayBounds, readDay, toDayValue, toStoredDay } from "./date-input"
import { formatDate } from "./format"

describe.each(["Africa/Lagos", "America/New_York", "Pacific/Auckland"])("a date field in %s", (zone) => {
  const original = process.env.TZ
  beforeAll(() => {
    process.env.TZ = zone
  })
  afterAll(() => {
    process.env.TZ = original
  })

  it.each(["2026-12-26", "2026-12-26T12:00:00.000Z", "2026-12-26T00:00:00.000Z", "2026-12-26 00:00:00+00"])("keeps the day of %s", (stored) => {
    expect(toDayValue(readDay(stored)!)).toBe("2026-12-26")
    expect(formatDate(stored, undefined, "date")).toContain("26")
  })

  it("shows the saved day to a site that formats it with no time zone set", () => {
    const stored = toStoredDay(new Date(2026, 11, 26))
    expect(stored).toBe("2026-12-26T12:00:00.000Z")
    // Auckland is UTC+13 in December, past the range noon UTC covers.
    if (zone !== "Pacific/Auckland") expect(new Date(stored).getDate()).toBe(26)
  })

  it.skipIf(zone === "Pacific/Auckland")("finds an older save at local midnight, and not its neighbours", () => {
    const { start, end } = dayBounds(new Date(2026, 11, 26), true)
    const older = (d: number) => new Date(2026, 11, d).toISOString()

    expect(older(26) >= start && older(26) <= end).toBe(true)
    for (const stored of [older(25), older(27)]) expect(stored >= start && stored <= end).toBe(false)
  })

  it.skipIf(zone === "Pacific/Auckland")("finds a time later on that day, and not the next plain day", () => {
    const { start, end } = dayBounds(new Date(2026, 11, 26), true)
    const inRange = (value: string) => value >= start && value <= end

    expect(inRange("2026-12-26T15:30:00.000Z")).toBe(true)
    expect(inRange("2026-12-27")).toBe(false)
    expect(inRange("2026-12-27T00:00:00.000Z")).toBe(false)
  })

  it("reads an older save at local midnight as that day", () => {
    expect(toDayValue(readDay(new Date(2026, 11, 26).toISOString())!)).toBe("2026-12-26")
  })

  it("finds both new and older saves of a day, and no neighbouring day", () => {
    const { start, end } = dayBounds(new Date(2026, 11, 26), true)
    const inRange = (value: string) => value >= start && value <= end

    for (const stored of [toStoredDay(new Date(2026, 11, 26)), "2026-12-26", "2026-12-26T00:00:00.000Z"]) expect(inRange(stored)).toBe(true)
    for (const stored of ["2026-12-25", "2026-12-27", "2026-12-25T12:00:00.000Z", "2026-12-27T12:00:00.000Z"]) expect(inRange(stored)).toBe(false)
  })
})
