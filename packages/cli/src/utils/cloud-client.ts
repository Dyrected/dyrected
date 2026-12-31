import { loadCommandEnv } from "./env.js";

/** Where and as whom a command talks to Dyrected Cloud. Shared by `deploy` and `secrets`. */
export interface CloudTarget {
  apiKey: string;
  siteId: string;
  apiUrl: string;
}

export interface CloudTargetOptions {
  /** A project secret key. Read from `DYRECTED_SECRET_KEY` when omitted. */
  apiKey?: string;
  projectId?: string;
  siteId?: string;
  url?: string;
  envPath?: string;
}

/** Where the CLI looks for the Cloud API URL, in priority order, before falling back to Dyrected Cloud. */
const URL_ENV_VARS = ["DYRECTED_URL", "NEXT_PUBLIC_DYRECTED_URL", "NUXT_PUBLIC_DYRECTED_URL", "VITE_DYRECTED_URL"] as const;

const DEFAULT_CLOUD_URL = "https://cloud.dyrected.com";

/**
 * The dashboard's setup guide sets `DYRECTED_URL` to the project's own address, which is what a website reads content
 * from but cannot take a deploy. For a live project on Dyrected's domain the Cloud API is known, so use it. Every other
 * address is left alone, staging and environment hosts (`name--env`, `name.stg`) included: a secret key only goes
 * where it was pointed.
 */
const isProjectHost = (hostname: string) => /^(?!.*--)[a-z0-9-]+\.dyrected\.app$/.test(hostname);

function cloudApiFor(url: string) {
  if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) {
    throw new Error(`"${url}" is not a web address. Set DYRECTED_URL or pass --url with the full address, such as ${DEFAULT_CLOUD_URL}.`);
  }
  return isProjectHost(new URL(url).hostname) ? DEFAULT_CLOUD_URL : url.replace(/\/$/, "");
}

/**
 * The key commands use to change a project: the secret key. `DYRECTED_API_KEY` is still read, for self-hosted servers
 * and for CI jobs that hold the secret key under that name.
 */
export const commandKeyFromEnv = () => process.env.DYRECTED_SECRET_KEY || process.env.DYRECTED_API_KEY;

/** Set by Dyrected Cloud on a request made with a rotated key that is about to stop working. */
const KEY_EXPIRY_HEADER = "Dyrected-Key-Expires";
let warnedAboutExpiry = false;

export async function resolveCloudTarget(options: CloudTargetOptions, cwd = process.cwd()): Promise<CloudTarget> {
  await loadCommandEnv({ cwd, envPath: options.envPath });

  const apiKey = options.apiKey || commandKeyFromEnv();
  const siteId =
    options.projectId ||
    options.siteId ||
    process.env.DYRECTED_PROJECT_ID ||
    process.env.DYRECTED_SITE_ID;
  if (!apiKey || !siteId) {
    throw new Error(
      "Set DYRECTED_SECRET_KEY and DYRECTED_PROJECT_ID (or pass --api-key and --project-id; legacy DYRECTED_SITE_ID and --site-id are also accepted) to talk to Dyrected Cloud.",
    );
  }

  const fromEnv = URL_ENV_VARS.map((name) => process.env[name]).find(Boolean);
  const apiUrl = cloudApiFor(options.url || fromEnv || DEFAULT_CLOUD_URL);

  return { apiKey, siteId, apiUrl };
}

export class CloudRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: any,
  ) {
    super(message);
    this.name = "CloudRequestError";
  }
}

/**
 * A project address (`<slug>.<project domain>`) serves only `/auth`, `/admin` and the project's own API. It answers
 * every other path, `/cloud/*` and `/sites/*` included, with this generic 404, which is how a CLI pointed at one by
 * mistake shows up. The Cloud API's own "project not found" 404 has a different body, so it is left alone.
 */
const isProjectAddressNotFound = (status: number, body: any) =>
  status === 404 && body?.error === true && body?.code === "NOT_FOUND" && body?.message === "Not found.";

/** The environment variable that supplied this URL, if one did, so the message can say where to look. */
const urlSource = (apiUrl: string): string | undefined =>
  URL_ENV_VARS.find((name) => process.env[name]?.replace(/\/$/, "") === apiUrl);

export async function cloudRequest<T = any>(
  target: CloudTarget,
  path: string,
  init: { method?: string; body?: unknown } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const headers = { "Content-Type": "application/json", "X-API-Key": target.apiKey };
  const requestInit: RequestInit = {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  };

  let response = await fetchImpl(`${target.apiUrl}/cloud/workspaces/projects/${target.siteId}${path}`, requestInit);
  if (response.status === 404) {
    response = await fetchImpl(`${target.apiUrl}/cloud/workspaces/sites/${target.siteId}${path}`, requestInit);
  }

  const expires = response.headers?.get(KEY_EXPIRY_HEADER);
  if (expires && !warnedAboutExpiry) {
    warnedAboutExpiry = true;
    console.warn(`This key was rotated and stops working at ${expires}. Update DYRECTED_SECRET_KEY to the new key.`);
  }

  const body = await response.json().catch(() => ({}));
  if (isProjectAddressNotFound(response.status, body)) {
    const source = urlSource(target.apiUrl);
    throw new CloudRequestError(
      `${target.apiUrl} is a project address, not the Dyrected Cloud API, so it cannot take this request. ` +
        `Point the CLI at the Cloud API (${DEFAULT_CLOUD_URL} unless you run your own) with DYRECTED_URL or --url.` +
        (source ? ` The URL came from ${source}${source === "DYRECTED_URL" ? "." : "; DYRECTED_URL takes priority over it."}` : ""),
      response.status,
      body,
    );
  }
  if (!response.ok) {
    throw new CloudRequestError(body?.message || response.statusText || `Request failed (${response.status})`, response.status, body);
  }
  return body as T;
}
