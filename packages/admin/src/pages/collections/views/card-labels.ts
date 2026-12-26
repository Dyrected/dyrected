/** Field types whose value does not say what it is, so a card names it. */
const UNLABELLED_VALUE_TYPES = new Set(["number", "money", "date", "datetime", "time", "boolean", "json"])

export function needsCardLabel(field: { type?: string }): boolean {
  return UNLABELLED_VALUE_TYPES.has(field.type ?? "")
}
