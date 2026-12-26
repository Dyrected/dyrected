import { describe, expect, it } from "vitest"
import { parseDateInput, readDate, showDate } from "./date-input"

describe("date inputs", () => {
  it("shows dates with the month as a word and a 12-hour time", () => {
    const date = new Date(2026, 11, 26, 20, 5)
    expect(showDate(date)).toBe("26 Dec 2026")
    expect(showDate(date, true)).toBe("26 Dec 2026, 8:05 pm")
  })

  it("reads the ways people type a date", () => {
    for (const text of ["26 Dec 2026", "December 26, 2026", "2026-12-26", "26/12/2026"]) {
      expect(parseDateInput(text)).toEqual(new Date(2026, 11, 26))
    }
    expect(parseDateInput("26 Dec 2026, 8:05pm", true)).toEqual(new Date(2026, 11, 26, 20, 5))
    expect(parseDateInput("26/12/2026 20:05", true)).toEqual(new Date(2026, 11, 26, 20, 5))
  })

  it("refuses what isn't a date", () => {
    for (const text of ["", "soon", "31 Feb 2026", "26 Dec 26"]) expect(parseDateInput(text)).toBeNull()
  })

  it("keeps a bare date on its own day", () => {
    expect(readDate("2026-12-26")).toEqual(new Date(2026, 11, 26))
  })
})
