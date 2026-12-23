import { MAX_TOTAL_FILE_BYTES, SIGNATURE_HEADER, SUBMIT_ENDPOINT, type FileUpload, type SignedSubmission, type SubmissionResult } from "../shared/types.js";

export { SIGNATURE_HEADER, SUBMIT_ENDPOINT, MAX_TOTAL_FILE_BYTES } from "../shared/types.js";
export type { FileUpload, SignedSubmission, SubmissionInput, SubmissionResult } from "../shared/types.js";

type HeaderMap = Headers | Record<string, string | string[] | undefined>;

function readHeader(headers: HeaderMap | undefined, name: string): string | undefined {
  if (!headers) return undefined;
  const target = name.toLowerCase();
  if (typeof Headers !== "undefined" && headers instanceof Headers) {
    return headers.get(target) ?? undefined;
  }
  const record = headers as Record<string, string | string[] | undefined>;
  for (const [key, value] of Object.entries(record)) {
    if (key.toLowerCase() !== target) continue;
    return Array.isArray(value) ? value[0] : value;
  }
  return undefined;
}

/**
 * Extracts the visitor's IP address from incoming proxy headers.
 * Checks Cloudflare's header first, then `x-real-ip`, then the first hop of `x-forwarded-for`.
 */
export function extractVisitorIp(headers: HeaderMap | undefined): string | undefined {
  const cf = readHeader(headers, "cf-connecting-ip")?.trim();
  if (cf) return cf;
  const real = readHeader(headers, "x-real-ip")?.trim();
  if (real) return real;
  const forwarded = readHeader(headers, "x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return undefined;
}

function bytesToHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Signs a submission payload with HMAC-SHA256 using Web Crypto so it runs on Node, Edge, Next.js, and Nuxt/Nitro.
 * Returns the serialized JSON body and headers matching `@dyrected/core`'s `hmacSignature` check.
 */
export async function signFormSubmission(
  payload: SignedSubmission,
  secret: string,
): Promise<{ body: string; signature: string; headers: Record<string, string> }> {
  const body = JSON.stringify(payload);
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  const signature = bytesToHex(digest);
  return {
    body,
    signature,
    headers: {
      "content-type": "application/json",
      [SIGNATURE_HEADER]: signature,
    },
  };
}

function isFileLike(value: unknown): value is File {
  return typeof value === "object" && value !== null && typeof (value as File).arrayBuffer === "function" && typeof (value as File).name === "string";
}

function appendValue(values: Record<string, unknown>, key: string, next: unknown) {
  if (!(key in values)) {
    values[key] = next;
    return;
  }
  const existing = values[key];
  values[key] = Array.isArray(existing) ? [...existing, next] : [existing, next];
}

async function parseMultipartBody(
  formData: FormData,
): Promise<{ ok: true; payload: Record<string, unknown> } | { ok: false; result: SubmissionResult }> {
  const form = String(formData.get("form") ?? "");
  const key = String(formData.get("key") ?? "");
  const captchaTokenRaw = formData.get("captchaToken");
  const websiteRaw = formData.get("website");
  const values: Record<string, unknown> = {};

  const valuesJson = formData.get("values");
  if (typeof valuesJson === "string" && valuesJson.trim()) {
    try {
      const parsed = JSON.parse(valuesJson);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        Object.assign(values, parsed);
      }
    } catch {
      return { ok: false, result: { ok: false, code: "invalid", message: "The form answers could not be read." } };
    }
  }

  let totalBytes = 0;
  for (const [entryKey, entryValue] of formData.entries()) {
    if (entryKey === "form" || entryKey === "key" || entryKey === "captchaToken" || entryKey === "website" || entryKey === "values") {
      continue;
    }
    if (isFileLike(entryValue)) {
      if (entryValue.size === 0) continue;
      totalBytes += entryValue.size;
      if (totalBytes > MAX_TOTAL_FILE_BYTES) {
        return {
          ok: false,
          result: {
            ok: false,
            code: "invalid",
            message: `All attached files together must be ${Math.round((MAX_TOTAL_FILE_BYTES / 1024 / 1024) * 10) / 10} MB or smaller.`,
          },
        };
      }
      const bytes = new Uint8Array(await entryValue.arrayBuffer());
      const upload: FileUpload = {
        name: entryValue.name || "file",
        type: entryValue.type || "application/octet-stream",
        data: bytesToBase64(bytes),
      };
      const fieldName = entryKey.endsWith("[]") ? entryKey.slice(0, -2) : entryKey;
      appendValue(values, fieldName, upload);
    } else if (typeof entryValue === "string") {
      const fieldName = entryKey.endsWith("[]") ? entryKey.slice(0, -2) : entryKey;
      appendValue(values, fieldName, entryValue);
    }
  }

  return {
    ok: true,
    payload: {
      form,
      key,
      values,
      ...(typeof captchaTokenRaw === "string" && captchaTokenRaw ? { captchaToken: captchaTokenRaw } : {}),
      ...(typeof websiteRaw === "string" && websiteRaw ? { website: websiteRaw } : {}),
    },
  };
}

async function parseIncomingRequest(
  request: Request,
): Promise<{ ok: true; payload: Record<string, unknown> } | { ok: false; result: SubmissionResult }> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("multipart/form-data")) {
    try {
      const formData = await request.formData();
      return await parseMultipartBody(formData);
    } catch {
      return { ok: false, result: { ok: false, code: "invalid", message: "The form upload could not be read." } };
    }
  }
  try {
    const json = await request.json();
    if (!json || typeof json !== "object" || Array.isArray(json)) {
      return { ok: false, result: { ok: false, code: "invalid", message: "This does not look like a form submission." } };
    }
    return { ok: true, payload: json as Record<string, unknown> };
  } catch {
    return { ok: false, result: { ok: false, code: "invalid", message: "This does not look like a form submission." } };
  }
}

export interface ForwardFormSubmissionArgs {
  /** The incoming Web `Request` (JSON or `multipart/form-data`). */
  request?: Request;
  /** Already-parsed submission body, used when the host framework parsed it already. */
  body?: unknown;
  /** Headers to read the visitor's IP from. Defaults to `request.headers`. */
  headers?: HeaderMap;
  /** Base URL of your Dyrected API, for example `https://example.com/dyrected`. */
  dyrectedUrl: string;
  /** Shared secret matching `FORM_BUILDER_SECRET` (or your `secretName`) in Dyrected. */
  secret: string;
  /** Optional `fetch` override for testing or custom runtimes. */
  fetch?: typeof globalThis.fetch;
}

/**
 * Parses an incoming browser submission (JSON or multipart), stamps the timestamp and visitor IP,
 * signs it with your shared secret, and forwards it to `/api/webhooks/form-builder/submit`.
 */
export async function forwardFormSubmission(args: ForwardFormSubmissionArgs): Promise<{ status: number; body: SubmissionResult }> {
  let raw: Record<string, unknown>;
  if (args.body !== undefined) {
    if (!args.body || typeof args.body !== "object" || Array.isArray(args.body)) {
      return { status: 422, body: { ok: false, code: "invalid", message: "This does not look like a form submission." } };
    }
    raw = args.body as Record<string, unknown>;
  } else if (args.request) {
    const parsed = await parseIncomingRequest(args.request);
    if (!parsed.ok) return { status: 422, body: parsed.result };
    raw = parsed.payload;
  } else {
    return { status: 422, body: { ok: false, code: "invalid", message: "No submission body was received." } };
  }

  const form = typeof raw.form === "string" ? raw.form : "";
  const key = typeof raw.key === "string" ? raw.key : "";
  const values = raw.values && typeof raw.values === "object" && !Array.isArray(raw.values) ? (raw.values as Record<string, unknown>) : undefined;

  if (!form || !key || !values) {
    return { status: 422, body: { ok: false, code: "invalid", message: "This does not look like a form submission." } };
  }

  const ip = extractVisitorIp(args.headers ?? args.request?.headers);
  const signedPayload: SignedSubmission = {
    form,
    key,
    values,
    ...(typeof raw.captchaToken === "string" ? { captchaToken: raw.captchaToken } : {}),
    ...(typeof raw.website === "string" ? { website: raw.website } : {}),
    ...(ip ? { ip } : {}),
    timestamp: Math.floor(Date.now() / 1000),
  };

  if (!args.secret) {
    return { status: 503, body: { ok: false, code: "unavailable", message: "The form service is not configured yet." } };
  }

  const { body, headers } = await signFormSubmission(signedPayload, args.secret);
  const endpoint = `${args.dyrectedUrl.replace(/\/+$/, "")}/api/webhooks/${SUBMIT_ENDPOINT}`;
  const runFetch = args.fetch ?? globalThis.fetch;

  let response: Response;
  try {
    response = await runFetch(endpoint, { method: "POST", headers, body });
  } catch {
    return { status: 503, body: { ok: false, code: "unavailable", message: "Could not reach the form service. Please try again in a moment." } };
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      const result = (await response.json()) as SubmissionResult;
      return { status: response.status, body: result };
    } catch {
      // Fall through to generic failure below.
    }
  }

  return {
    status: response.status || 503,
    body: {
      ok: false,
      code: "unavailable",
      message: response.ok ? "Unexpected response from the form service." : "We could not save your submission right now. Please try again.",
    },
  };
}

export interface SubmitHandlerOptions<TContext = Request> {
  /** Base URL of your Dyrected API, for example `https://example.com/dyrected`. */
  dyrectedUrl: string | ((context: TContext) => string);
  /** Shared secret matching `FORM_BUILDER_SECRET` (or your `secretName`) in Dyrected. */
  secret: string | (() => string);
  /** Optional `fetch` override for testing or calling `app.request` directly. */
  fetch?: typeof globalThis.fetch;
}

const resolveValue = <T, C>(value: T | ((context: C) => T), context: C): T => (typeof value === "function" ? (value as (c: C) => T)(context) : value);

/**
 * Builds a standard Web `Request => Response` POST handler that signs and forwards browser form submissions.
 * Works directly in Next.js App Router (`app/api/forms/submit/route.ts`), Remix, SvelteKit, and Edge workers.
 */
export function createFormSubmitHandler(options: SubmitHandlerOptions<Request>): (request: Request) => Promise<Response> {
  return async (request: Request) => {
    const result = await forwardFormSubmission({
      request,
      dyrectedUrl: resolveValue(options.dyrectedUrl, request),
      secret: typeof options.secret === "function" ? options.secret() : options.secret,
      fetch: options.fetch,
    });
    return new Response(JSON.stringify(result.body), {
      status: result.status,
      headers: { "content-type": "application/json" },
    });
  };
}

/** Next.js App Router alias for {@link createFormSubmitHandler}. */
export const createNextSubmitHandler = createFormSubmitHandler;

async function readNodeRequest(req: any): Promise<Request> {
  const host = readHeader(req.headers, "host") ?? "localhost";
  const protocol = readHeader(req.headers, "x-forwarded-proto") ?? (req.socket?.encrypted ? "https" : "http");
  const url = `${protocol}://${host}${req.url ?? "/api/forms/submit"}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers ?? {})) {
    if (typeof value === "string") headers.set(key, value);
    else if (Array.isArray(value)) headers.set(key, value.join(", "));
  }
  const chunks: Uint8Array[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? new TextEncoder().encode(chunk) : new Uint8Array(chunk));
  }
  const total = chunks.reduce((sum, part) => sum + part.byteLength, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const part of chunks) {
    merged.set(part, offset);
    offset += part.byteLength;
  }
  return new Request(url, { method: req.method ?? "POST", headers, body: merged });
}

/**
 * Builds a Nuxt/Nitro server route handler (`server/api/forms/submit.post.ts`) without requiring `h3` at runtime.
 * Supports JSON and multipart submissions and preserves the visitor's IP address for rate limiting.
 */
export function createNuxtSubmitHandler(options: SubmitHandlerOptions<any>): (event: any) => Promise<SubmissionResult> {
  return async (event: any) => {
    const headers: HeaderMap | undefined = event?.web?.request?.headers ?? event?.node?.req?.headers ?? event?.headers;
    const dyrectedUrl = resolveValue(options.dyrectedUrl, event);
    const secret = typeof options.secret === "function" ? options.secret() : options.secret;

    let result: { status: number; body: SubmissionResult };
    if (event?.web?.request instanceof Request) {
      result = await forwardFormSubmission({
        request: event.web.request,
        headers,
        dyrectedUrl,
        secret,
        fetch: options.fetch,
      });
    } else if (event?.node?.req) {
      const request = await readNodeRequest(event.node.req);
      result = await forwardFormSubmission({
        request,
        headers,
        dyrectedUrl,
        secret,
        fetch: options.fetch,
      });
    } else {
      result = { status: 422, body: { ok: false, code: "invalid", message: "Unsupported request event." } };
    }

    if (event?.node?.res) {
      event.node.res.statusCode = result.status;
    }
    if (typeof event?.node?.res?.setHeader === "function") {
      event.node.res.setHeader("content-type", "application/json");
    }
    return result.body;
  };
}
