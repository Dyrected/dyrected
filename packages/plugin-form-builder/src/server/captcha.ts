import type { SecretRef } from "@dyrected/core";

/** What a provider is asked when it checks one answer. */
export interface CaptchaCheck {
  /** The widget's answer, sent by the visitor's browser. */
  token: string;
  /** The provider's secret key, already looked up. */
  secret: string;
  /** The visitor's address, when the website passed it. Providers use it as a hint. */
  ip?: string;
}

/**
 * A spam check the form asks the visitor to pass. The plugin ships helpers for the common ones, and `customCaptcha`
 * covers any other, so a site is never tied to one vendor.
 *
 * The browser shows the provider's widget and sends its answer along with the form. The server then checks that answer
 * with `verify`, using a secret key that never leaves the server.
 */
export interface CaptchaProvider {
  /** Names the widget for the page: `"turnstile"`, `"recaptcha"`, `"hcaptcha"`, or your own word. */
  provider: string;
  /** The public key the widget needs. Safe to send to the browser. */
  siteKey?: string;
  /** The secret key, as a value or `secretRef("NAME")`. */
  secret: string | SecretRef;
  /** Hosts `verify` calls, so the plugin can declare them. */
  egress: string[];
  /** Resolves to `true` when the answer is genuine. Resolve to `false` or throw to refuse the submission. */
  verify(check: CaptchaCheck): Promise<boolean>;
}

const VERIFY_TIMEOUT_MS = 5_000;

/** Posts the answer to a provider's verification address and returns its JSON. Returns `undefined` when the provider cannot be reached. */
async function siteVerify(url: string, fields: Record<string, string | undefined>): Promise<Record<string, unknown> | undefined> {
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) if (value !== undefined) body.set(key, value);
  try {
    const response = await fetch(url, { method: "POST", body, signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS) });
    if (!response.ok) return undefined;
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

interface ProviderOptions {
  /** The public key for the widget. */
  siteKey: string;
  /** The secret key, as a value or `secretRef("NAME")`. */
  secret: string | SecretRef;
}

/**
 * Cloudflare Turnstile.
 *
 * @example
 * formBuilderPlugin({ captcha: turnstile({ siteKey: "0x4AAA…", secret: secretRef("TURNSTILE_SECRET") }) })
 */
export function turnstile(options: ProviderOptions): CaptchaProvider {
  return {
    provider: "turnstile",
    siteKey: options.siteKey,
    secret: options.secret,
    egress: ["challenges.cloudflare.com"],
    async verify({ token, secret, ip }) {
      const result = await siteVerify("https://challenges.cloudflare.com/turnstile/v0/siteverify", { secret, response: token, remoteip: ip });
      return result?.success === true;
    },
  };
}

/**
 * Google reCAPTCHA, version 2 or 3. For version 3, set `minScore`: an answer scoring below it is refused.
 *
 * @example
 * formBuilderPlugin({ captcha: recaptcha({ siteKey: "6Lc…", secret: secretRef("RECAPTCHA_SECRET"), minScore: 0.5 }) })
 */
export function recaptcha(options: ProviderOptions & { minScore?: number }): CaptchaProvider {
  return {
    provider: "recaptcha",
    siteKey: options.siteKey,
    secret: options.secret,
    egress: ["www.google.com"],
    async verify({ token, secret, ip }) {
      const result = await siteVerify("https://www.google.com/recaptcha/api/siteverify", { secret, response: token, remoteip: ip });
      if (result?.success !== true) return false;
      return options.minScore === undefined || (typeof result.score === "number" && result.score >= options.minScore);
    },
  };
}

/**
 * hCaptcha.
 *
 * @example
 * formBuilderPlugin({ captcha: hcaptcha({ siteKey: "10000000-…", secret: secretRef("HCAPTCHA_SECRET") }) })
 */
export function hcaptcha(options: ProviderOptions): CaptchaProvider {
  return {
    provider: "hcaptcha",
    siteKey: options.siteKey,
    secret: options.secret,
    egress: ["api.hcaptcha.com"],
    async verify({ token, secret, ip }) {
      const result = await siteVerify("https://api.hcaptcha.com/siteverify", { secret, response: token, remoteip: ip });
      return result?.success === true;
    },
  };
}

/**
 * Any other spam check: Friendly Captcha, Altcha, a proof-of-work script of your own. You decide what the widget sends
 * and how the answer is checked.
 *
 * @example
 * formBuilderPlugin({
 *   captcha: customCaptcha({
 *     provider: "friendly-captcha",
 *     siteKey: "FC…",
 *     secret: secretRef("FRIENDLY_SECRET"),
 *     egress: ["api.friendlycaptcha.com"],
 *     verify: async ({ token, secret }) => {
 *       const res = await fetch("https://api.friendlycaptcha.com/api/v1/siteverify", {
 *         method: "POST",
 *         headers: { "content-type": "application/json" },
 *         body: JSON.stringify({ solution: token, secret }),
 *       });
 *       return ((await res.json()) as { success?: boolean }).success === true;
 *     },
 *   }),
 * })
 */
export function customCaptcha(options: Omit<CaptchaProvider, "egress"> & { egress?: string[] }): CaptchaProvider {
  return { ...options, egress: options.egress ?? [] };
}
