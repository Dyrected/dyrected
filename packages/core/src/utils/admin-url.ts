import type { Context } from "hono";

/** Path the admin UI is assumed to be mounted at when nothing else is configured. */
export const DEFAULT_ADMIN_PATH = "/admin";

/**
 * Resolves the URL of the admin UI used as the base for emailed links
 * (invites, password resets).
 *
 * Precedence: `config.admin.adminUrl` → `DYRECTED_ADMIN_URL` env var →
 * the base URL the client sent (the page the admin is running on) → `/admin`.
 * Relative values are resolved against the incoming request's origin.
 */
export function resolveAdminUrl(
  c: Context,
  config: { admin?: { adminUrl?: string } },
  clientUrl?: unknown,
): string {
  const configured =
    config.admin?.adminUrl?.trim() ||
    process.env.DYRECTED_ADMIN_URL?.trim() ||
    (typeof clientUrl === "string" ? clientUrl.trim() : "") ||
    DEFAULT_ADMIN_PATH;

  try {
    return new URL(configured, c.req.url).toString();
  } catch {
    return configured;
  }
}

/** Appends a query param to a URL that may already carry a query string. */
export function appendQueryParam(url: string, key: string, value: string): string {
  return `${url}${url.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(value)}`;
}

/** Thrown when a caller asks for an emailed link that points at an untrusted origin. */
export class InvalidActionUrlError extends Error {
  readonly code = "INVALID_ACTION_URL";

  constructor(message: string) {
    super(message);
    this.name = "InvalidActionUrlError";
  }
}

type ActionUrlConfig = {
  admin?: { adminUrl?: string; siteUrl?: string };
  cors?: { origins?: string[] };
};

function toOrigin(value: string | undefined, base?: string): string | null {
  if (!value || !value.trim()) return null;
  try {
    return new URL(value.trim(), base).origin;
  } catch {
    return null;
  }
}

/**
 * Origins an emailed link (invite, password reset) may point at.
 *
 * - the origin the request arrived on (the admin's own forms send same-origin links),
 * - `admin.adminUrl` / `DYRECTED_ADMIN_URL` and `admin.siteUrl`,
 * - `cors.origins`, because those are the front ends already trusted to call the API,
 * - the collection's `auth.allowedActionOrigins`.
 *
 * The request origin comes from the incoming URL, so production deployments
 * should sit behind a proxy that only forwards known hosts, or set
 * `admin.adminUrl` so the default link never depends on it.
 */
export function resolveAllowedActionOrigins(
  c: Context,
  config: ActionUrlConfig,
  extraOrigins: readonly string[] = [],
): Set<string> {
  const allowed = new Set<string>();
  const add = (origin: string | null) => {
    if (origin) allowed.add(origin);
  };

  add(toOrigin(c.req.url));
  add(toOrigin(config.admin?.adminUrl, c.req.url));
  add(toOrigin(process.env.DYRECTED_ADMIN_URL, c.req.url));
  add(toOrigin(config.admin?.siteUrl, c.req.url));
  for (const origin of config.cors?.origins ?? []) {
    if (origin !== "*") add(toOrigin(origin));
  }
  for (const origin of extraOrigins) add(toOrigin(origin));
  return allowed;
}

/**
 * Resolves the URL placed in an invite or password-reset email.
 *
 * - `requested` comes from the request body and is **untrusted**: it must be a
 *   string whose origin is allowed (see {@link resolveAllowedActionOrigins}),
 *   otherwise an {@link InvalidActionUrlError} is thrown. Relative values
 *   resolve against the request origin.
 * - `configured` comes from developer config (`auth.urls.*`) and is trusted.
 * - With neither, the admin URL is used.
 */
export function resolveActionUrl(
  c: Context,
  config: ActionUrlConfig,
  input: {
    requested?: unknown;
    configured?: string;
    allowedOrigins?: readonly string[];
  } = {},
): string {
  const { requested, configured, allowedOrigins } = input;

  if (requested !== undefined && requested !== null && requested !== "") {
    if (typeof requested !== "string" || !requested.trim()) {
      throw new InvalidActionUrlError("The link URL must be a non-empty string.");
    }
    let resolved: URL;
    try {
      resolved = new URL(requested.trim(), c.req.url);
    } catch {
      throw new InvalidActionUrlError("The link URL is not a valid URL.");
    }
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      throw new InvalidActionUrlError("The link URL must use http or https.");
    }
    if (!resolveAllowedActionOrigins(c, config, allowedOrigins).has(resolved.origin)) {
      throw new InvalidActionUrlError(
        `The link origin ${resolved.origin} is not allowed. Add it to admin.adminUrl, admin.siteUrl, cors.origins or the collection's auth.allowedActionOrigins.`,
      );
    }
    return resolved.toString();
  }

  if (configured && configured.trim().length > 0) {
    try {
      return new URL(configured.trim(), c.req.url).toString();
    } catch {
      return configured.trim();
    }
  }
  return resolveAdminUrl(c, config);
}
