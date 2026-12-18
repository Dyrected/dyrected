/**
 * Request limits for endpoints. An endpoint is a public URL anyone can find, so the limits are separate
 * from the content API's and stricter than it where nothing vouches for the caller.
 */

interface Bucket {
  tokens: number;
  updatedAt: number;
}

/** A token bucket: `burst` requests at once, refilled to `perMinute` over a minute. */
export function createBucketLimiter(options: { perMinute: number; burst: number }) {
  const buckets = new Map<string, Bucket>();
  const refillPerMs = options.perMinute / 60_000;

  const sweep = (now: number) => {
    if (buckets.size < 5_000) return;
    for (const [key, bucket] of buckets) {
      if (now - bucket.updatedAt > 120_000) buckets.delete(key);
    }
  };

  return {
    /** True when the key has a token left. Does not take one. */
    hasToken(key: string, now = Date.now()): boolean {
      const bucket = buckets.get(key);
      if (!bucket) return true;
      return Math.min(options.burst, bucket.tokens + (now - bucket.updatedAt) * refillPerMs) >= 1;
    },
    /** Takes one token. `retryAfterSeconds` says how long to wait when there is none. */
    take(key: string, now = Date.now()): { ok: true } | { ok: false; retryAfterSeconds: number } {
      sweep(now);
      const bucket = buckets.get(key) ?? { tokens: options.burst, updatedAt: now };
      bucket.tokens = Math.min(options.burst, bucket.tokens + (now - bucket.updatedAt) * refillPerMs);
      bucket.updatedAt = now;
      if (bucket.tokens < 1) {
        buckets.set(key, bucket);
        return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((1 - bucket.tokens) / refillPerMs / 1000)) };
      }
      bucket.tokens -= 1;
      buckets.set(key, bucket);
      return { ok: true };
    },
  };
}

export const ENDPOINT_LIMITS = {
  /** Per endpoint, for every caller together. */
  endpoint: { perMinute: 120, burst: 30 },
  /** Per source address, counted only when verification fails, to slow guessing and floods. */
  failedVerification: { perMinute: 30, burst: 30 },
  /** Per source address, for endpoints with `verify: "none"`. */
  unverified: { perMinute: 20, burst: 20 },
} as const;
