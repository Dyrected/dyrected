---
"@dyrected/core": minor
---

Add endpoints, so outside services such as payment providers can call your app. Declare one with `defineEndpoint` under the new `endpoints` config key and it is served at `/api/webhooks/<name>`. Every endpoint must say how the caller proves who it is: `hmacSignature()` (Paystack, GitHub, Shopify), `stripeSignature()`, `sharedSecret()` or your own `customVerifier()`. The signature is checked over the exact bytes received, in constant time, before your handler or any body parsing runs, and secrets are named, never written in config.

A handler runs as a service actor of its own, so a collection can allow it by name (`user?.service === "paystack"`), and gets `server`, the Server API bound to that actor. Set `idempotencyKey` and a delivery the provider sends twice, even at the same moment, runs the handler once. Endpoints send no CORS headers, ignore cookies and tokens, cap the body size, and rate limit callers, with a tighter limit for callers that fail verification or use `verify: "none"`. Plugins add endpoints with `ctx.addEndpoint`, named `<plugin>/<name>`. The pure functions `verifyHmac`, `verifyStripeSignature` and `verifySharedSecret` are exported from `@dyrected/core/server`.
