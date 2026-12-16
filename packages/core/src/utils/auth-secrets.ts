/**
 * Fields on an auth collection's documents that must never leave the server:
 * the password hash and the bookkeeping used for lockout and password reset.
 *
 * Every code path that returns an auth document to a client strips these,
 * including documents reached through a populated relationship (for example a
 * post whose `author` points at an auth collection).
 */
export const AUTH_SECRET_KEYS = [
  "password",
  "salt",
  "hash",
  "resetPasswordToken",
  "resetPasswordExpires",
  "loginAttempts",
  "lockUntil",
  "lockedUntil",
] as const;

/** Returns a shallow copy of `doc` without {@link AUTH_SECRET_KEYS}. Non-objects pass through. */
export function stripAuthSecrets<T>(doc: T): T {
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return doc;
  const copy: Record<string, unknown> = { ...(doc as Record<string, unknown>) };
  for (const key of AUTH_SECRET_KEYS) delete copy[key];
  return copy as T;
}
