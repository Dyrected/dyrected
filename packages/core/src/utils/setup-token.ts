import { createHash, timingSafeEqual } from "node:crypto";

/** Request header that may carry the setup token instead of the `setupToken` body field. */
export const SETUP_TOKEN_HEADER = "x-dyrected-setup-token";

/**
 * The secret that guards creation of the first admin account, from the
 * `DYRECTED_SETUP_TOKEN` environment variable. `undefined` when none is set,
 * which leaves `first-user` open to whoever reaches it first.
 */
export function getConfiguredSetupToken(): string | undefined {
  const token = process.env.DYRECTED_SETUP_TOKEN?.trim();
  return token ? token : undefined;
}

/**
 * Compares a supplied token with the expected one without leaking where they
 * differ. Both sides are hashed first so the comparison always sees equal
 * lengths.
 */
export function matchesSetupToken(provided: unknown, expected: string): boolean {
  if (typeof provided !== "string" || provided.length === 0) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(provided), digest(expected));
}

let warnedAboutOpenSetup = false;

/**
 * Returns `true` once per process when a production deployment is waiting for
 * its first admin without a setup token, so the caller can log a single
 * warning instead of one per request.
 */
export function shouldWarnAboutOpenSetup(): boolean {
  if (warnedAboutOpenSetup || process.env.NODE_ENV !== "production") return false;
  if (getConfiguredSetupToken()) return false;
  warnedAboutOpenSetup = true;
  return true;
}

/** Test hook: lets a test observe the once-per-process warning again. */
export function resetOpenSetupWarning(): void {
  warnedAboutOpenSetup = false;
}
