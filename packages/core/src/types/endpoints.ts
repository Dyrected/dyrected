import type { ServerClient } from "../server-client.js";
import type { ReadonlyDatabaseAdapter } from "./adapters.js";
import type { TaskLogger } from "./tasks.js";

export type EndpointMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** The algorithms a signature can use. SHA-1 exists for older providers that still sign with it. */
export type HmacAlgorithm = "sha1" | "sha256" | "sha512";

/**
 * Names of secrets, never the values. Each name is looked up when a request arrives, first in
 * `config.secrets` and then in `process.env`. Pass several names to rotate a secret: a request
 * that matches any one of them is accepted.
 */
export type SecretNames = string | readonly string[];

/** A signature in a header, computed over the exact bytes of the body. Paystack, GitHub and Shopify work this way. */
export interface HmacVerifier {
  type: "hmac";
  secret: SecretNames;
  /** The header that carries the signature. */
  header: string;
  algorithm: HmacAlgorithm;
  /** How the signature is written in the header. Default `"hex"`. */
  encoding?: "hex" | "base64";
  /** Text before the signature in the header, for example `"sha256="` for GitHub. */
  prefix?: string;
}

/** Stripe's scheme: a timestamp and a signature in one header, with a window in which a request is fresh. */
export interface StripeVerifier {
  type: "stripe";
  secret: SecretNames;
  /** The header that carries `t=...,v1=...`. Default `"stripe-signature"`. */
  header?: string;
  /** How old a request may be, in seconds. Default 300. */
  toleranceSeconds?: number;
}

/** A secret the caller sends as is, in a header or a query parameter. */
export interface SharedSecretVerifier {
  type: "shared-secret";
  secret: SecretNames;
  /** The header that carries the secret. Give `header` or `query`. */
  header?: string;
  /** The query parameter that carries the secret. Give `header` or `query`. */
  query?: string;
}

/** Your own check, for schemes the built-in ones do not cover. It runs before the handler and sees no database. */
export interface CustomVerifier {
  type: "custom";
  verify: (request: EndpointVerifyContext) => boolean | Promise<boolean>;
}

export type EndpointVerifier = HmacVerifier | StripeVerifier | SharedSecretVerifier | CustomVerifier;

/** What a custom verifier is given. It carries no database and no content access, because nothing is trusted yet. */
export interface EndpointVerifyContext {
  /** The exact bytes received, as text. */
  rawBody: string;
  /** Lowercase header names. `cookie` and `authorization` are removed. */
  headers: Record<string, string>;
  query: Record<string, string>;
  method: string;
  /** Looks up a declared secret by name. */
  secret(name: string): Promise<string | undefined>;
}

export interface EndpointContext {
  /** JSON when `content-type` says so, an object for form posts, otherwise `undefined`. */
  body: unknown;
  /** The exact bytes received. Signatures are computed over these, never over re-serialised JSON. */
  rawBody: string;
  /** Lowercase header names. `cookie` and `authorization` are removed. */
  headers: Record<string, string>;
  query: Record<string, string>;
  method: string;
  /** Set when a verifier accepted the request, with the kind that did. `null` for `verify: "none"`. */
  verified: { by: string } | null;
  /** The key `idempotencyKey` returned for this delivery, if the endpoint sets one. */
  idempotencyKey?: string;
  /**
   * Reads and writes content as the endpoint's own service actor, through access rules and hooks.
   * Add `overrideAccess: true` to a call to skip the rules; the delivery log records that as elevated.
   */
  server: ServerClient;
  /** Read-only access to the database. */
  db: ReadonlyDatabaseAdapter;
  logger: TaskLogger;
}

/** What a handler may return. See the table on the Webhooks page for how each one is answered. */
export type EndpointResult =
  | undefined
  | null
  | string
  | number
  | boolean
  | readonly unknown[]
  | Record<string, unknown>
  | Response;

export interface EndpointConfig {
  /**
   * The last part of the URL: lowercase letters, numbers and hyphens. Served at `/api/webhooks/<name>`.
   * A plugin's endpoints are named `<plugin>/<name>`. Must be unique.
   */
  name: string;
  /** Methods the endpoint answers. Anything else gets 405. Default `["POST"]`. */
  methods?: EndpointMethod[];
  /**
   * How the caller proves who it is. Required, because an endpoint is a public URL.
   * `"none"` is allowed for callers that cannot sign, gets the strictest rate limit, and
   * `dyrected doctor` warns about it.
   */
  verify: EndpointVerifier | "none";
  /** Largest body accepted, in bytes. Default 1 MB, at most 5 MB. */
  maxBodyBytes?: number;
  /** Only requests from these addresses are accepted, on top of `verify`. Needs `rateLimit.trustProxy` behind a proxy. */
  allowIps?: string[];
  /**
   * Tells which deliveries are the same event. Providers send some events more than once; with this set,
   * the handler runs once and a repeat gets the first answer back. Return `undefined` to skip the check.
   */
  idempotencyKey?: (request: { body: unknown; rawBody: string; headers: Record<string, string> }) => string | undefined;
  /** The work. Throw to make the provider retry, return normally to say "received". */
  handler: (context: EndpointContext) => EndpointResult | Promise<EndpointResult>;
}
