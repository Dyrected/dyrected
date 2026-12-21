---
"@dyrected/core": patch
"@dyrected/plugin-form-builder": patch
---

Export pure plugin authoring helpers (`defineEndpoint`, `hmacSignature`, `stripeSignature`, `sharedSecret`, `customVerifier`, `secretRef`, `isSecretRef`, `definePage`, `defineWorkspace`, `defineView`/`defineAction`, and `display*`) from `@dyrected/core/plugins` so plugins using endpoints and secrets can bundle and run in Dyrected Cloud's Node-free isolate, and update `@dyrected/plugin-form-builder`'s `requires.core` to `^2.33.0`.
