/**
 * Signature checks as plain functions. They take the exact bytes that were received, compare in constant
 * time, and answer `true` or `false` without saying why, so a plugin or a test can use them without an endpoint.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { HmacAlgorithm } from "../types/endpoints.js";

/** Compares two strings in constant time. Different lengths are simply unequal. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  // Hash both so the comparison always sees equal lengths and does not leak the length of the secret.
  const l = createHmac("sha256", "dyrected").update(left).digest();
  const r = createHmac("sha256", "dyrected").update(right).digest();
  return timingSafeEqual(l, r) && left.length === right.length;
}

export function computeHmac(rawBody: string, secret: string, algorithm: HmacAlgorithm, encoding: "hex" | "base64" = "hex"): string {
  return createHmac(algorithm, secret).update(rawBody, "utf8").digest(encoding);
}

export interface VerifyHmacInput {
  rawBody: string;
  /** The header value as received, including any prefix. Missing means rejected. */
  signature: string | undefined;
  /** Every secret that may have signed it. One match is enough, which allows rotating a secret. */
  secrets: readonly string[];
  algorithm: HmacAlgorithm;
  encoding?: "hex" | "base64";
  prefix?: string;
}

/**
 * True when the signature matches the body for one of the secrets.
 *
 * @example
 * verifyHmac({ rawBody, signature: headers["x-paystack-signature"], secrets: [key], algorithm: "sha512" })
 */
export function verifyHmac({ rawBody, signature, secrets, algorithm, encoding = "hex", prefix = "" }: VerifyHmacInput): boolean {
  if (!signature || (prefix && !signature.startsWith(prefix))) return false;
  const received = signature.slice(prefix.length).trim();
  if (!received) return false;
  let ok = false;
  // Always check every secret, so the time taken does not say which one matched.
  for (const secret of secrets) {
    if (!secret) continue;
    const expected = computeHmac(rawBody, secret, algorithm, encoding);
    if (safeEqual(encoding === "hex" ? received.toLowerCase() : received, expected)) ok = true;
  }
  return ok;
}

export interface VerifyStripeInput {
  rawBody: string;
  /** The `stripe-signature` header as received. */
  header: string | undefined;
  secrets: readonly string[];
  /** How old a request may be, in seconds. Default 300. */
  toleranceSeconds?: number;
  /** The current time in milliseconds. Tests pass their own. */
  now?: number;
}

/** True when a `t=...,v1=...` header signs `<t>.<body>` for one of the secrets and `t` is recent. */
export function verifyStripeSignature({ rawBody, header, secrets, toleranceSeconds = 300, now = Date.now() }: VerifyStripeInput): boolean {
  if (!header) return false;
  let timestamp: string | undefined;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key === "t") timestamp = value;
    else if (key === "v1") signatures.push(value.toLowerCase());
  }
  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) return false;
  // A replayed request carries an old timestamp, so a window that can't be switched off closes that door.
  if (Math.abs(now / 1000 - Number(timestamp)) > toleranceSeconds) return false;

  let ok = false;
  for (const secret of secrets) {
    if (!secret) continue;
    const expected = computeHmac(`${timestamp}.${rawBody}`, secret, "sha256");
    for (const signature of signatures) {
      if (safeEqual(signature, expected)) ok = true;
    }
  }
  return ok;
}

/** True when the received value equals one of the secrets. */
export function verifySharedSecret(received: string | undefined, secrets: readonly string[]): boolean {
  if (!received) return false;
  let ok = false;
  for (const secret of secrets) {
    if (secret && safeEqual(received, secret)) ok = true;
  }
  return ok;
}
