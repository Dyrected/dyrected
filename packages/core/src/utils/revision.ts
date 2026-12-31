import { createHash } from "node:crypto";

/**
 * Serialises with sorted keys and without empty values, so the same stored record gives the same text whichever way
 * the database ordered its columns.
 */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, entry]) => entry !== null && entry !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, entry]) => [key, canonical(entry)]),
    );
  }
  return value;
}

/** A short fingerprint of a stored record, used to refuse a change made against an older version of it. */
export function revisionOf(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(canonical(value ?? {})))
    .digest("hex")
    .slice(0, 32);
}
