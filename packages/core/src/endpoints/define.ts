import type {
  CustomVerifier,
  EndpointConfig,
  EndpointVerifier,
  HmacVerifier,
  SharedSecretVerifier,
  StripeVerifier,
} from "../types/endpoints.js";

/** Secret names look like environment variables. Anything else is probably the secret itself. */
const SECRET_NAME = /^[A-Z][A-Z0-9_]*$/;
const ENDPOINT_NAME = /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)?$/;
export const MAX_ENDPOINT_BODY_BYTES = 5 * 1024 * 1024;

function assertSecretNames(endpoint: string, secret: string | readonly string[]): void {
  const names = typeof secret === "string" ? [secret] : secret;
  if (names.length === 0) throw new Error(`[dyrected] Endpoint "${endpoint}": give at least one secret name.`);
  for (const name of names) {
    if (!SECRET_NAME.test(name)) {
      throw new Error(
        `[dyrected] Endpoint "${endpoint}": "${name.slice(0, 4)}..." does not look like a secret name. ` +
          `Give the name of the secret, for example "PAYSTACK_SECRET_KEY", not its value, so the secret stays out of your code.`,
      );
    }
  }
}

/**
 * Declares an address that outside services can call, such as a payment provider's webhook.
 * Add it to `endpoints` in your config. It is served at `/api/webhooks/<name>`.
 *
 * @example
 * defineEndpoint({
 *   name: "paystack",
 *   verify: hmacSignature({ secret: "PAYSTACK_SECRET_KEY", header: "x-paystack-signature", algorithm: "sha512" }),
 *   idempotencyKey: ({ body }) => (body as any)?.data?.reference,
 *   async handler({ body, server }) {
 *     // ...
 *     return { received: true };
 *   },
 * });
 */
export function defineEndpoint(endpoint: EndpointConfig): EndpointConfig {
  if (!ENDPOINT_NAME.test(endpoint.name)) {
    throw new Error(
      `[dyrected] Endpoint name "${endpoint.name}" is not valid. Use lowercase letters, numbers and hyphens, for example "paystack".`,
    );
  }
  if (endpoint.verify === undefined) {
    throw new Error(
      `[dyrected] Endpoint "${endpoint.name}" needs \`verify\`. Use hmacSignature(), stripeSignature() or sharedSecret(), ` +
        `or write verify: "none" if the caller cannot sign.`,
    );
  }
  if (endpoint.maxBodyBytes !== undefined && !(endpoint.maxBodyBytes > 0 && endpoint.maxBodyBytes <= MAX_ENDPOINT_BODY_BYTES)) {
    throw new Error(`[dyrected] Endpoint "${endpoint.name}": maxBodyBytes must be between 1 and ${MAX_ENDPOINT_BODY_BYTES}.`);
  }
  if (typeof endpoint.handler !== "function") {
    throw new Error(`[dyrected] Endpoint "${endpoint.name}" needs a \`handler\` function.`);
  }
  if (endpoint.verify !== "none" && endpoint.verify.type !== "custom") {
    assertSecretNames(endpoint.name, endpoint.verify.secret);
  }
  return endpoint;
}

/** Checks a signature in a header against the exact bytes of the body. */
export function hmacSignature(options: Omit<HmacVerifier, "type">): HmacVerifier {
  return { type: "hmac", ...options };
}

/** Checks Stripe's `t=...,v1=...` header, and refuses requests older than the tolerance. */
export function stripeSignature(options: Omit<StripeVerifier, "type">): StripeVerifier {
  return { type: "stripe", ...options };
}

/** Checks a secret the caller sends in a header or query parameter. */
export function sharedSecret(options: Omit<SharedSecretVerifier, "type">): SharedSecretVerifier {
  if (!options.header && !options.query) {
    throw new Error("[dyrected] sharedSecret() needs `header` or `query`.");
  }
  return { type: "shared-secret", ...options };
}

/** Your own verification, for schemes the built-in verifiers do not cover. */
export function customVerifier(verify: CustomVerifier["verify"]): EndpointVerifier {
  return { type: "custom", verify };
}
