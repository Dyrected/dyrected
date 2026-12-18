/**
 * Encrypts the secrets an admin types into the Channels tab before they are stored, so a database dump
 * or backup does not contain a working API key. AES-256-GCM with a key derived from the app's
 * `encryptionKey`. This protects data at rest; it does not protect against someone who can run code in
 * your app, because the app has to be able to decrypt in order to send.
 */

const PREFIX = "enc:v1:";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function deriveKey(secret: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: encoder.encode("dyrected-notifications"), info: encoder.encode("channel-secrets-v1") },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Whether a stored value is something `encryptSecret` made. */
export function isEncrypted(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(PREFIX);
}

/** Encrypts a secret. The result is `enc:v1:<iv>:<ciphertext>`, different every time because the IV is random. */
export async function encryptSecret(plain: string, key: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await deriveKey(key), encoder.encode(plain));
  return `${PREFIX}${toBase64Url(iv)}:${toBase64Url(new Uint8Array(cipher))}`;
}

/** Decrypts what `encryptSecret` made. Throws a readable error when the key is wrong or the value was changed. */
export async function decryptSecret(stored: string, key: string): Promise<string> {
  const [iv, cipher] = stored.slice(PREFIX.length).split(":");
  if (!isEncrypted(stored) || !iv || !cipher) throw new Error("The stored secret is not in a format this plugin can read.");
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64Url(iv) }, await deriveKey(key), fromBase64Url(cipher));
    return decoder.decode(plain);
  } catch {
    throw new Error("The stored secret could not be decrypted. The encryptionKey has probably changed since it was saved, so enter the secret again.");
  }
}
