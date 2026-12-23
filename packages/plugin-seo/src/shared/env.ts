/** True when the site runs in production: `VERCEL_ENV` decides where it is set, `NODE_ENV` otherwise. */
export function isProduction(): boolean {
  if (typeof process === "undefined") return false;
  // Read literal keys so bundlers and Cloud's compatibility check can analyze them statically.
  const vercel = process.env.VERCEL_ENV;
  return vercel !== undefined ? vercel === "production" : process.env.NODE_ENV === "production";
}

/** True outside production, where hints for the developer are shown. */
export function isDevelopment(): boolean {
  return !isProduction();
}

/** Turns the `indexable` option into a yes or no. */
export function isIndexable(setting: boolean | "production" | undefined): boolean {
  if (typeof setting === "boolean") return setting;
  return isProduction();
}

const warned = new Set<string>();

/** Shows a hint once, in development only, so a mistake is not silent and production logs stay clean. */
export function hint(key: string, message: string): void {
  if (!isDevelopment() || warned.has(key)) return;
  warned.add(key);
  console.warn(`[plugin-seo] ${message}`);
}

/** For tests: forget which hints were shown, so each test sees its own. */
export function resetHints(): void {
  warned.clear();
}
