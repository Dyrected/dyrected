/**
 * Answers a request to `/api/webhooks/<name>`.
 *
 * The order is deliberate: method, caller address, rate limit, body size, verification, and only then the
 * body is parsed and the handler runs. A request that fails an early step never reaches your code, so a
 * flood of forged calls costs a hash, not a handler.
 */
import { ENDPOINT_PATH_PREFIX } from "./paths.js";
import { createHash } from "node:crypto";
import type { Context } from "hono";
import type { DyrectedContext } from "../app.js";
import { getFunctionRuntime } from "../runtime/function-runtime.js";
import type { DyrectedConfig } from "../types/app-config.js";
import type {
  EndpointConfig,
  EndpointContext,
  EndpointResult,
  EndpointVerifier,
  EndpointVerifyContext,
} from "../types/endpoints.js";
import type { TaskLogger } from "../types/tasks.js";
import { createReadonlyDb } from "../utils/readonly-db.js";
import { endpointServerClient } from "./context.js";
import { MAX_ENDPOINT_BODY_BYTES } from "./define.js";
import { createDeliveryStore, type DeliveryStore } from "./deliveries.js";
import { ENDPOINT_LIMITS, createBucketLimiter } from "./limits.js";
import { verifyHmac, verifySharedSecret, verifyStripeSignature } from "./verify.js";

export { ENDPOINT_PATH_PREFIX };
const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;
/** Headers that carry the caller's credentials for other systems. Handlers never see them. */
const HIDDEN_HEADERS = new Set(["cookie", "authorization", "proxy-authorization"]);
const HOP_BY_HOP = new Set(["connection", "keep-alive", "transfer-encoding", "upgrade", "te", "trailer", "proxy-authenticate", "proxy-authorization"]);

interface EndpointLogger extends TaskLogger {
  debug(obj: unknown, msg?: string): void;
}

/** The app's logger scoped to one endpoint, or the console when the app has none. */
function resolveLogger(config: DyrectedConfig, endpoint: string): EndpointLogger {
  const base = (config as unknown as { logger?: { child?: (bindings: unknown) => EndpointLogger } }).logger;
  if (base && typeof base.child === "function") return base.child({ component: "endpoints", endpoint });
  const prefix = `[dyrected/endpoints] ${endpoint}`;
  return {
    debug: () => undefined,
    info: (obj, msg) => console.info(prefix, msg ?? "", obj),
    warn: (obj, msg) => console.warn(prefix, msg ?? "", obj),
    error: (obj, msg) => console.error(prefix, msg ?? "", obj),
  };
}

type Outcome = "ok" | "rejected" | "duplicate" | "error" | "in-progress";

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });

const failure = (status: number, message: string, headers?: Record<string, string>) =>
  json(status, { error: true, message }, headers);

/** Every failed verification answers the same way, so a caller cannot tell a wrong secret from a missing header. */
const unauthorized = () => failure(401, "Unauthorized");

function lowerHeaders(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => {
    const name = key.toLowerCase();
    if (!HIDDEN_HEADERS.has(name)) out[name] = value;
  });
  return out;
}

function queryOf(url: URL): Record<string, string> {
  const out: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

async function readCapped(request: Request, max: number): Promise<Uint8Array | "too-large"> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) return "too-large";
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return "too-large";
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function parseBody(contentType: string, rawBody: string): unknown {
  const type = contentType.split(";")[0]!.trim().toLowerCase();
  if (type === "application/json" || type.endsWith("+json")) {
    if (rawBody.trim() === "") return undefined;
    try {
      return JSON.parse(rawBody);
    } catch {
      // A valid signature over bad JSON is the provider's bug. The handler still gets `rawBody` and decides.
      return undefined;
    }
  }
  if (type === "application/x-www-form-urlencoded") {
    return Object.fromEntries(new URLSearchParams(rawBody));
  }
  return undefined;
}

const isBinaryType = (contentType: string) => {
  const type = contentType.split(";")[0]!.trim().toLowerCase();
  return (
    type.startsWith("multipart/") ||
    type === "application/octet-stream" ||
    type.startsWith("image/") ||
    type.startsWith("audio/") ||
    type.startsWith("video/")
  );
};

async function resolveSecrets(config: DyrectedConfig, names: string | readonly string[]): Promise<string[]> {
  const list = typeof names === "string" ? [names] : names;
  const found: string[] = [];
  for (const name of list) {
    const value = (await config.secrets?.resolve(name)) ?? process.env[name];
    if (value) found.push(value);
  }
  return found;
}

function isHttpStatus(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 200 && value <= 599;
}

/** Turns what a handler returned into a response. See the table on the Webhooks page. */
export function toEndpointResponse(result: EndpointResult | { status: number; headers?: Record<string, string>; body?: unknown }): Response {
  if (result === undefined || result === null) return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  if (result instanceof Response) {
    const headers = new Headers(result.headers);
    for (const name of HOP_BY_HOP) headers.delete(name);
    headers.set("cache-control", "no-store");
    return new Response(result.body, { status: isHttpStatus(result.status) ? result.status : 500, headers });
  }
  if (typeof result === "object" && !Array.isArray(result)) {
    const shaped = result as { status?: unknown; headers?: unknown; body?: unknown };
    const keys = Object.keys(result);
    if (isHttpStatus(shaped.status) && keys.every((key) => ["status", "headers", "body"].includes(key))) {
      const headers = new Headers({ "cache-control": "no-store" });
      for (const [name, value] of Object.entries((shaped.headers as Record<string, string> | undefined) ?? {})) {
        if (!HOP_BY_HOP.has(name.toLowerCase())) headers.set(name, String(value));
      }
      const body = shaped.body;
      if (body === undefined || body === null) return new Response(null, { status: shaped.status, headers });
      if (typeof body === "string") return new Response(body, { status: shaped.status, headers });
      headers.set("content-type", "application/json");
      return new Response(JSON.stringify(body), { status: shaped.status, headers });
    }
  }
  return json(200, result);
}

export interface EndpointHandlerOptions {
  /** Replaces the clock. Tests use it. */
  now?: () => number;
  /** Where deliveries are logged. Defaults to the app's logger. */
  logger?: TaskLogger & { debug(obj: unknown, msg?: string): void };
}

/**
 * Builds the request handler for every endpoint in the config. Mount it on `/api/webhooks/*`.
 */
export function createEndpointHandler(config: DyrectedConfig, options: EndpointHandlerOptions = {}) {
  const endpoints = new Map<string, EndpointConfig>((config.endpoints ?? []).map((endpoint) => [endpoint.name, endpoint]));
  const db = config.db;
  const readonlyDb = db ? createReadonlyDb(db) : undefined;
  const deliveries: DeliveryStore | undefined = db ? createDeliveryStore(db) : undefined;
  const perEndpoint = createBucketLimiter(ENDPOINT_LIMITS.endpoint);
  const failedByIp = createBucketLimiter(ENDPOINT_LIMITS.failedVerification);
  const unverifiedByIp = createBucketLimiter(ENDPOINT_LIMITS.unverified);
  const now = options.now ?? Date.now;

  async function verify(
    endpoint: EndpointConfig,
    verifier: EndpointVerifier,
    input: { rawBody: string; headers: Record<string, string>; query: Record<string, string>; method: string },
  ): Promise<boolean> {
    switch (verifier.type) {
      case "hmac": {
        const secrets = await resolveSecrets(config, verifier.secret);
        return verifyHmac({
          rawBody: input.rawBody,
          signature: input.headers[verifier.header.toLowerCase()],
          secrets,
          algorithm: verifier.algorithm,
          encoding: verifier.encoding,
          prefix: verifier.prefix,
        });
      }
      case "stripe": {
        const secrets = await resolveSecrets(config, verifier.secret);
        return verifyStripeSignature({
          rawBody: input.rawBody,
          header: input.headers[(verifier.header ?? "stripe-signature").toLowerCase()],
          secrets,
          toleranceSeconds: verifier.toleranceSeconds,
          now: now(),
        });
      }
      case "shared-secret": {
        const secrets = await resolveSecrets(config, verifier.secret);
        const received = verifier.header ? input.headers[verifier.header.toLowerCase()] : verifier.query ? input.query[verifier.query] : undefined;
        return verifySharedSecret(received, secrets);
      }
      case "custom": {
        const context: EndpointVerifyContext = {
          ...input,
          secret: async (name) => (await resolveSecrets(config, name))[0],
        };
        try {
          const accepted = await getFunctionRuntime(config).invoke<boolean>(verifier.verify, [context], {
            surface: "endpoint.verify",
            path: `endpoints.${endpoint.name}.verify`,
          });
          return accepted === true;
        } catch {
          return false;
        }
      }
      default:
        return false;
    }
  }

  return async function handleEndpoint(c: Context<DyrectedContext>): Promise<Response> {
    const started = now();
    const url = new URL(c.req.url);
    const name = decodeURIComponent(url.pathname.slice(url.pathname.indexOf(ENDPOINT_PATH_PREFIX) + ENDPOINT_PATH_PREFIX.length)).replace(/\/+$/, "");
    const endpoint = endpoints.get(name);
    if (!endpoint) return failure(404, "Not found");
    const logger = options.logger ?? resolveLogger(config, endpoint.name);

    const method = c.req.method.toUpperCase();
    const allowed = endpoint.methods ?? ["POST"];
    if (!allowed.includes(method as never)) {
      return failure(405, "Method not allowed", { allow: allowed.join(", ") });
    }

    const ip = (c.get("clientIp") as string | undefined) ?? "unknown";
    let outcome: Outcome = "rejected";
    let status = 0;
    let verifiedBy: string | null = null;
    let elevated = false;
    let idempotencyKey: string | undefined;
    let bodySize = 0;
    let bodyHash: string | undefined;

    const finish = (response: Response, result: Outcome): Response => {
      outcome = result;
      status = response.status;
      // Forged calls are not logged at info, or an attack would become a log-volume problem.
      const level = result === "rejected" ? "debug" : result === "error" ? "error" : "info";
      logger[level](
        {
          endpoint: endpoint.name,
          outcome,
          status,
          durationMs: now() - started,
          verifiedBy,
          idempotencyKey,
          elevated,
          bodyBytes: bodySize,
          bodySha256: bodyHash,
        },
        "Endpoint delivery",
      );
      return response;
    };

    if (endpoint.allowIps && !endpoint.allowIps.includes(ip)) {
      return finish(unauthorized(), "rejected");
    }

    const limited = perEndpoint.take(endpoint.name, started);
    if (!limited.ok) {
      return finish(failure(429, "Too many requests", { "retry-after": String(limited.retryAfterSeconds) }), "rejected");
    }
    if (endpoint.verify === "none") {
      const unverified = unverifiedByIp.take(`${endpoint.name}\0${ip}`, started);
      if (!unverified.ok) {
        return finish(failure(429, "Too many requests", { "retry-after": String(unverified.retryAfterSeconds) }), "rejected");
      }
    } else if (!failedByIp.hasToken(ip, started)) {
      return finish(failure(429, "Too many requests", { "retry-after": "60" }), "rejected");
    }

    const contentType = c.req.header("content-type") ?? "";
    if (isBinaryType(contentType)) return finish(failure(415, "Unsupported media type"), "rejected");

    const max = Math.min(endpoint.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES, MAX_ENDPOINT_BODY_BYTES);
    const bytes = await readCapped(c.req.raw, max);
    if (bytes === "too-large") return finish(failure(413, "Payload too large"), "rejected");
    let rawBody: string;
    try {
      rawBody = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return finish(failure(415, "Unsupported media type"), "rejected");
    }
    bodySize = bytes.byteLength;
    bodyHash = createHash("sha256").update(bytes).digest("hex");

    const headers = lowerHeaders(c.req.raw.headers);
    const query = queryOf(url);

    if (endpoint.verify !== "none") {
      const accepted = await verify(endpoint, endpoint.verify, { rawBody, headers, query, method });
      if (!accepted) {
        failedByIp.take(ip, started);
        return finish(unauthorized(), "rejected");
      }
      verifiedBy = endpoint.verify.type;
    }

    const body = parseBody(contentType, rawBody);

    if (endpoint.idempotencyKey) {
      try {
        idempotencyKey = endpoint.idempotencyKey({ body, rawBody, headers }) || undefined;
      } catch {
        idempotencyKey = undefined;
      }
    }

    let claimId: string | undefined;
    if (idempotencyKey && deliveries) {
      const claim = await deliveries.claim(endpoint.name, idempotencyKey, started);
      if (claim.outcome === "replay") {
        const replay = claim.response;
        return finish(
          new Response(replay.body ?? null, {
            status: replay.status,
            headers: { "cache-control": "no-store", ...(replay.contentType ? { "content-type": replay.contentType } : {}) },
          }),
          "duplicate",
        );
      }
      if (claim.outcome === "in-progress") {
        return finish(failure(409, "This delivery is still being processed", { "retry-after": "2" }), "in-progress");
      }
      claimId = claim.id;
    }

    const context: EndpointContext = {
      body,
      rawBody,
      headers,
      query,
      method,
      verified: verifiedBy ? { by: verifiedBy } : null,
      idempotencyKey,
      server: endpointServerClient(config, endpoint.name, () => {
        elevated = true;
      }),
      db: readonlyDb!,
      logger,
    };

    let response: Response;
    try {
      const result = await getFunctionRuntime(config).invoke<EndpointResult>(endpoint.handler, [context], {
        surface: "endpoint",
        path: `endpoints.${endpoint.name}.handler`,
      });
      response = toEndpointResponse(result);
    } catch (error) {
      // A failed run is forgotten, so the provider's retry runs the handler again.
      if (claimId) await deliveries!.release(claimId);
      const statusCode = (error as { statusCode?: unknown })?.statusCode;
      if (typeof statusCode === "number" && Number.isInteger(statusCode) && statusCode >= 400 && statusCode <= 599) {
        return finish(failure(statusCode, error instanceof Error ? error.message : "Request failed"), "error");
      }
      // Details go to the log, never to the caller.
      logger.error({ err: error }, "Endpoint handler failed");
      return finish(failure(500, "Internal Server Error"), "error");
    }

    if (claimId) {
      const copy = response.clone();
      const stored = await copy.text();
      await deliveries!
        .complete(claimId, { status: response.status, contentType: response.headers.get("content-type") ?? undefined, body: stored })
        .catch(async () => {
          // If the answer can't be kept, the claim is released so a retry is not told "still running" forever.
          await deliveries!.release(claimId!);
        });
    }
    return finish(response, "ok");
  };
}
