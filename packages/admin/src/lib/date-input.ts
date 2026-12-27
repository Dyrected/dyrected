import { format, isValid, parse } from "date-fns"

/** How a date reads in an input: the month is a word, so day and month can't be mistaken for each other. */
export const DATE_INPUT_FORMAT = "d MMM yyyy"
export const DATE_TIME_INPUT_FORMAT = "d MMM yyyy, h:mm a"

/**
 * A stored value as a local date. A bare `2026-12-26` is that day here, not midnight in London. Text that isn't a
 * date, such as `31 Feb 2026`, is `undefined` even where `new Date` would roll it over into March.
 */
export function readDate(value: string | Date | undefined): Date | undefined {
  if (!value) return undefined
  if (value instanceof Date) return isValid(value) ? value : undefined
  const day = /^(\d{4}-\d{2}-\d{2})(?=$|[T ])/.exec(value)?.[1]
  if (!day) return parseDateInput(value, true) ?? undefined
  const local = parse(day, "yyyy-MM-dd", new Date())
  if (!isValid(local)) return undefined
  if (day === value) return local
  const moment = new Date(value)
  return isValid(moment) ? moment : undefined
}

// A day alone, or the noon UTC it is saved as. Midnight UTC is how a database date column hands a plain day back.
const PLAIN_DAY = /^(\d{4}-\d{2}-\d{2})(?:[T ](?:00|12):00(?::00(?:\.0+)?)?(?:Z|\+00(?::?00)?)?)?$/

/** Whether a value is a saved day, with no time of day worth showing. */
export const isStoredDay = (value: string): boolean => PLAIN_DAY.test(value)

/**
 * The value of a `date` field as a calendar day: the 26th stays the 26th in every time zone. Anything with another
 * time of day, such as an older save at local midnight, is read as that moment. Not for `datetime` fields.
 */
export function readDay(value: string | Date | undefined): Date | undefined {
  const day = typeof value === "string" ? PLAIN_DAY.exec(value)?.[1] : undefined
  return readDate(day ?? value)
}

/** The day alone, as `2026-12-26`. */
export const toDayValue = (date: Date): string => format(date, "yyyy-MM-dd")

/**
 * How a `date` field is saved. Noon UTC is the same calendar day from UTC-12 to UTC+11, so a site can format the
 * value as it comes without the day moving.
 */
export const toStoredDay = (date: Date): string => `${toDayValue(date)}T12:00:00.000Z`

export const UNREADABLE_DATE = "That isn't a date. Type it like 26 Dec 2026, or use the calendar."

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

/**
 * The range a picked day covers when filtering.
 *
 * A `datetime` is a moment, so the range is the local start and end of that day.
 * A `date` is saved at noon UTC, but other entries hold the day alone, a time on
 * that day or the editor's local midnight, so the range stretches to match those
 * without reaching the next plain day.
 */
export function dayBounds(day: Date, dayOnly: boolean): { start: string; end: string } {
  const at = (h: number, m: number, s: number, ms: number) =>
    new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, s, ms).toISOString()
  if (!dayOnly) return { start: at(0, 0, 0, 0), end: at(23, 59, 59, 999) }

  const plain = toDayValue(day)
  const localMidnight = at(0, 0, 0, 0)
  const previous = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1)
  // Older saves east of London sit on the evening before, but never as early as that day's own noon.
  const reachesBack = localMidnight < plain && localMidnight > toStoredDay(previous)
  const [noon, localEnd, lastMoment] = [toStoredDay(day), at(23, 59, 59, 999), `${plain}T23:59:59.999Z`]
  const later = localEnd > noon ? localEnd : noon
  return { start: reachesBack ? localMidnight : plain, end: later < lastMoment ? later : lastMoment }
}
