/**
 * How a live-preview page decides which window it trusts.
 *
 * A preview page is loaded inside the Admin as an iframe. It receives draft
 * documents through `postMessage`, so it must only listen to the Admin that
 * framed it, and only send its own messages back to that Admin.
 */
export interface LivePreviewTrust {
  /**
   * The origin messages must come from, and the `targetOrigin` for messages
   * sent back. `"*"` only when it was passed explicitly or could not be derived.
   */
  origin: string;
  /**
   * `true` when `origin` is `"*"` because nothing better was known. The page
   * must then accept messages only from its direct parent window.
   */
  parentOnly: boolean;
}

/** Browser facts the origin can be derived from. All optional so this is easy to test. */
export interface LivePreviewEnvironment {
  /** `window.location.ancestorOrigins` (Chromium and Safari; not Firefox). */
  ancestorOrigins?: ArrayLike<string>;
  /** `document.referrer`: the URL that framed the page, when the browser sends it. */
  referrer?: string;
}

function toOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const origin = new URL(value).origin;
    return origin === "null" ? null : origin;
  } catch {
    return null;
  }
}

/**
 * Works out which origin a live-preview page should trust.
 *
 * 1. `serverURL` set to `"*"` keeps the old open behavior. It is an explicit opt-in.
 * 2. Any other `serverURL` is reduced to its origin, so `https://admin.example.com/admin`
 *    and `https://admin.example.com` both match the `event.origin` the browser reports.
 * 3. With no `serverURL`, the framing page's origin is read from
 *    `ancestorOrigins` or the referrer.
 * 4. If neither is available (for example a `no-referrer` policy in Firefox), the
 *    result is `"*"` with `parentOnly: true`: still open to any origin, but
 *    messages must come from the page's direct parent window.
 *
 * Set `serverURL` in production so step 4 is never needed.
 */
export function resolveLivePreviewOrigin(
  serverURL?: string,
  environment: LivePreviewEnvironment = {},
): LivePreviewTrust {
  if (serverURL === "*") return { origin: "*", parentOnly: false };

  const configured = toOrigin(serverURL);
  if (configured) return { origin: configured, parentOnly: false };

  const derived =
    toOrigin(environment.ancestorOrigins?.[0]) ?? toOrigin(environment.referrer);
  if (derived) return { origin: derived, parentOnly: false };

  return { origin: "*", parentOnly: true };
}
