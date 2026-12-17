/** One function per way of reaching someone. Each sends one message or throws with a reason safe to store. */
import type { Channel, EmailChannel, WebhookChannel, WhatsAppChannel } from "./types.js";

export interface OutgoingMessage {
  id: string;
  channel: Channel;
  /** The name of the saved channel to send through, when the message names one. */
  destination?: string;
  to: string;
  subject?: string;
  body: string;
  meta?: unknown;
}

/** The text of a failed response, trimmed, so a stored error is useful without being a data dump. */
async function failure(service: string, response: Response): Promise<Error> {
  const text = (await response.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 300);
  return new Error(`${service} answered ${response.status}${text ? `: ${text}` : ""}`);
}

export async function sendEmail(
  message: OutgoingMessage,
  options: EmailChannel,
  apiKey: string,
): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: options.from, to: [message.to], subject: message.subject ?? "", text: message.body }),
  });
  if (!response.ok) throw await failure("Resend", response);
}

export async function sendWhatsApp(
  message: OutgoingMessage,
  options: WhatsAppChannel,
  token: string,
): Promise<void> {
  const response = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(options.phoneNumberId)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: message.to.replace(/[^\d]/g, ""),
      type: "text",
      text: { body: message.body },
    }),
  });
  if (!response.ok) throw await failure("WhatsApp", response);
}

/** The message as one block of text: the subject on its own line first, when there is one. */
function plainText(message: OutgoingMessage, bold: (text: string) => string = (text) => text): string {
  return message.subject ? `${bold(message.subject)}\n${message.body}` : message.body;
}

/** The largest text Telegram accepts in one message. */
export const TELEGRAM_MAX_LENGTH = 4096;

export async function sendSlack(message: OutgoingMessage, webhookUrl: string): Promise<void> {
  // Slack's own bold. The URL is the credential, so it is never put in an error.
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: plainText(message, (text) => `*${text}*`) }),
  });
  if (!response.ok) throw await failure("Slack", response);
}

export async function sendTelegram(message: OutgoingMessage, botToken: string): Promise<void> {
  const response = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: message.to.trim(), text: plainText(message) }),
  });
  if (!response.ok) throw await failure("Telegram", response);
}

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
  const body = JSON.stringify({ id: message.id, channel: message.channel, to: message.to, subject: message.subject, body: message.body, meta: message.meta });
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  // Receivers verify this to know the call came from this app.
  if (secret) headers["X-Dyrected-Signature"] = `sha256=${await sign(secret, body)}`;
  const response = await fetch(options.url, { method: "POST", headers, body });
  if (!response.ok) throw await failure("The webhook", response);
}
