import { createDyrectedApp } from "../app.js";
import { InMemoryAdapter } from "../conformance/memory-adapter.js";
import type { DyrectedConfig } from "../types/app-config.js";
import { computeHmac } from "./verify.js";
import { ENDPOINT_PATH_PREFIX } from "./pipeline.js";

export interface TestEndpointOptions {
  /** The request body. An object is sent as JSON; a string is sent as it is. */
  body?: unknown;
  /** The method to call with. Default `"POST"`. */
  method?: string;
  /** Query parameters to add to the URL. */
  query?: Record<string, string>;
  /** Extra headers. Anything you set here wins over what `testEndpoint` writes. */
  headers?: Record<string, string>;
  /**
   * The values of the secrets the endpoint names, for example `{ PAYSTACK_SECRET_KEY: "sk_test" }`.
   * They are used to sign the request and to verify it, and never touch `process.env`.
   */
  secrets?: Record<string, string>;
  /** Send a signature that does not match, to see the endpoint refuse it. */
  badSignature?: boolean;
}

/** A config as written or as `defineConfig` returns it, which has read-only lists that `DyrectedConfig` refuses. */
type TestableConfig = Omit<DyrectedConfig, "blocks" | "collections" | "globals"> & {
  blocks?: readonly unknown[];
  collections: readonly unknown[];
  globals: readonly unknown[];
};

/**
 * Calls one of your endpoints the way a provider would and returns the response.
 *
 * It signs the request with the endpoint's own verifier, so your tests never hand-craft a signature, and it
 * runs the whole pipeline: signature check, body limits, idempotency, your handler and the response mapping.
 * A config without a `db`, such as a Dyrected Cloud one, gets a temporary in-memory database for the call.
 * To see a repeated delivery answered from memory, pass a config with the same `db` to both calls.
 *
 * @example
 * const res = await testEndpoint(config, "paystack", {
 *   body: { event: "charge.success", data: { reference: "ref_1" } },
 *   secrets: { PAYSTACK_SECRET_KEY: "sk_test" },
 * });
 * expect(res.status).toBe(200);
 */
export async function testEndpoint(
  rawConfig: TestableConfig,
  name: string,
  options: TestEndpointOptions = {},
): Promise<Response> {
  const config = rawConfig as DyrectedConfig;
  const endpoint = config.endpoints?.find((candidate) => candidate.name === name);
  if (!endpoint) throw new Error(`[dyrected] testEndpoint: no endpoint named "${name}". Add it to \`endpoints\` in the config.`);

  const secrets = options.secrets ?? {};
  const app = await createDyrectedApp({
    ...config,
    db: config.db ?? new InMemoryAdapter(),
    secrets: { resolve: async (secretName: string) => secrets[secretName] },
  });

  const rawBody = options.body === undefined ? "" : typeof options.body === "string" ? options.body : JSON.stringify(options.body);
  const headers: Record<string, string> = {};
  if (options.body !== undefined && typeof options.body !== "string") headers["content-type"] = "application/json";
  const query = new URLSearchParams(options.query);

  const firstSecret = (names: string | readonly string[]) => {
    const secretName = typeof names === "string" ? names : names[0]!;
    const value = secrets[secretName];
    if (value === undefined) {
      throw new Error(`[dyrected] testEndpoint: give a value for the secret "${secretName}" in \`secrets\`, so the request can be signed.`);
    }
    return options.badSignature ? `${value}-wrong` : value;
  };

  const verifier = endpoint.verify;
  if (verifier !== "none") {
    if (verifier.type === "hmac") {
      const signature = computeHmac(rawBody, firstSecret(verifier.secret), verifier.algorithm, verifier.encoding);
      headers[verifier.header.toLowerCase()] = `${verifier.prefix ?? ""}${signature}`;
    } else if (verifier.type === "stripe") {
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = computeHmac(`${timestamp}.${rawBody}`, firstSecret(verifier.secret), "sha256");
      headers[(verifier.header ?? "stripe-signature").toLowerCase()] = `t=${timestamp},v1=${signature}`;
    } else if (verifier.type === "shared-secret") {
      const value = firstSecret(verifier.secret);
      if (verifier.header) headers[verifier.header.toLowerCase()] = value;
      if (verifier.query) query.set(verifier.query, value);
    }
  }

  const search = query.toString();
  return app.request(`${ENDPOINT_PATH_PREFIX}${name}${search ? `?${search}` : ""}`, {
    method: options.method ?? "POST",
    headers: { ...headers, ...options.headers },
    body: rawBody === "" ? undefined : rawBody,
  });
}
