import type { SecretRef, SecretsProvider } from "../types/plugins.js";

/**
 * Names a secret without reading it, for hosts that look secrets up when a function runs.
 *
 * @example
 * notificationsPlugin({ apiKey: secretRef("RESEND_API_KEY") })
 */
export function secretRef(name: string): SecretRef {
  return { $secret: name };
}

export function isSecretRef(value: unknown): value is SecretRef {
  return !!value && typeof value === "object" && typeof (value as SecretRef).$secret === "string";
}

export async function resolveSecretValue(
  value: string | SecretRef | undefined,
  provider: SecretsProvider | undefined,
  plugin: string,
): Promise<string> {
  if (typeof value === "string" && value !== "") return value;
  if (!isSecretRef(value)) {
    throw new Error(`[dyrected] Plugin "${plugin}" needs a secret that was not provided.`);
  }
  // The environment is where a self-hosted app keeps secrets, and where Cloud puts a deployed function's declared
  // ones. Optional access, because a host may have no `process` at all.
  const secret = (await provider?.resolve(value.$secret)) ?? globalThis.process?.env?.[value.$secret];
  if (!secret) {
    throw new Error(
      `[dyrected] Plugin "${plugin}": the secret "${value.$secret}" was not found. On Cloud, run ` +
        `\`dyrected secrets set ${value.$secret}\`. Elsewhere, set the ${value.$secret} environment variable.`,
    );
  }
  return secret;
}
