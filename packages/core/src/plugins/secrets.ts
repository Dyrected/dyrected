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
  if (!provider) {
    throw new Error(
      `[dyrected] Plugin "${plugin}" refers to the secret "${value.$secret}" but \`config.secrets\` is not set. ` +
        `Pass the value itself, for example process.env.${value.$secret}.`,
    );
  }
  const secret = await provider.resolve(value.$secret);
  if (!secret) throw new Error(`[dyrected] Plugin "${plugin}": the secret "${value.$secret}" was not found.`);
  return secret;
}
