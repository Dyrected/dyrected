import type { WebhookChannel } from "../../shared/types.js";
import { failure, fetchWithTimeout, plainBody, type OutgoingMessage } from "./message.js";

/** HMAC-SHA256 as hex, with the Web Crypto API so it runs in a server, an edge runtime or an isolate. */
export async function sign(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function sendWebhook(
  message: OutgoingMessage,
  options: WebhookChannel,
  secret: string | undefined,
): Promise<void> {
  const body = JSON.stringify({ id: message.id, channel: message.channel, to: message.to, subject: message.subject, body: plainBody(message), meta: message.meta });
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  // Receivers verify this to know the call came from this app.
  if (secret) headers["X-Dyrected-Signature"] = `sha256=${await sign(secret, body)}`;
  const response = await fetchWithTimeout(options.url, { method: "POST", headers, body });
  if (!response.ok) throw await failure("The webhook", response);
}
