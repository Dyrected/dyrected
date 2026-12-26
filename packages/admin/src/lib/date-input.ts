import { format, isValid, parse } from "date-fns"

/** How a date reads in an input: the month is a word, so day and month can't be mistaken for each other. */
export const DATE_INPUT_FORMAT = "d MMM yyyy"
export const DATE_TIME_INPUT_FORMAT = "d MMM yyyy, h:mm a"

/** A stored value as a local date. A bare `2026-12-26` is that day here, not midnight in London. */
export function readDate(value: string | Date | undefined): Date | undefined {
  if (!value) return undefined
  const date =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? parse(value, "yyyy-MM-dd", new Date()) : new Date(value)
  return isValid(date) ? date : undefined
}

export function showDate(date: Date, withTime?: boolean): string {
  const text = format(date, withTime ? DATE_TIME_INPUT_FORMAT : DATE_INPUT_FORMAT)
  return text.replace(/(AM|PM)$/, (half) => half.toLowerCase())
}

const DATES = ["d MMM yyyy", "d MMMM yyyy", "MMM d yyyy", "MMMM d yyyy", "yyyy-MM-dd", "d/M/yyyy", "d-M-yyyy"]
const TIMES = ["h:mm a", "h:mma", "h a", "ha", "HH:mm"]

/** Reads what someone typed, such as `26 Dec 2026`, `2026-12-26` or `26/12/2026 8:05pm`. `null` if it isn't a date. */
export function parseDateInput(text: string, withTime?: boolean): Date | null {
  const cleaned = text.trim().replace(/,/g, " ").replace(/\s+/g, " ")
  if (!cleaned) return null
  const patterns = withTime ? [...DATES.flatMap((date) => TIMES.map((time) => `${date} ${time}`)), ...DATES] : DATES
  for (const pattern of patterns) {
    const date = parse(cleaned, pattern, new Date(2000, 0, 1))
    // A two-digit year would otherwise be taken as the year 26.
    if (isValid(date) && date.getFullYear() >= 1000) return date
  }
  // ISO timestamps, as copied from an export.
  const iso = /^\d{4}-\d{2}-\d{2}T/.test(cleaned) ? new Date(cleaned) : null
  return iso && isValid(iso) ? iso : null
}
