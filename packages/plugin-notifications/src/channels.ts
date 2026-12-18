/** One function per way of reaching someone. Each sends one message or throws with a reason safe to store. */
import { htmlToText, sanitizeEmailHtml } from "./html.js";
import type { Channel, EmailChannel, SmtpSettings, WebhookChannel, WhatsAppChannel } from "./types.js";

export interface OutgoingMessage {
  id: string;
  channel: Channel;
  /** The name of the saved channel to send through, when the message names one. */
  destination?: string;
  to: string;
  subject?: string;
  body: string;
  /** `"html"` when the body is basic HTML. Email sends both the HTML and a plain-text copy. */
  format?: "text" | "html";
  meta?: unknown;
}

/** The text of a failed response, trimmed, so a stored error is useful without being a data dump. */
async function failure(service: string, response: Response): Promise<Error> {
  const text = (await response.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 300);
  return new Error(`${service} answered ${response.status}${text ? `: ${text}` : ""}`);
}

/** The body of an email: both the HTML and its plain-text copy for an HTML message, and just the text otherwise. */
function emailBody(message: OutgoingMessage): { text: string; html?: string } {
  if (message.format !== "html") return { text: message.body };
  const html = sanitizeEmailHtml(message.body);
  return { text: htmlToText(html), html };
}

/** The body for a channel that cannot show formatting. A message that is HTML is turned into its words. */
function plainBody(message: OutgoingMessage): string {
  return message.format === "html" ? htmlToText(message.body) : message.body;
}

/** Sends through Resend's API. */
export async function sendEmail(
  message: OutgoingMessage,
  options: { from: string },
  apiKey: string,
): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: options.from, to: [message.to], subject: message.subject ?? "", ...emailBody(message) }),
  });
  if (!response.ok) throw await failure("Resend", response);
}

/** The part of nodemailer this plugin uses. */
interface Mailer {
  createTransport(options: Record<string, unknown>): {
    sendMail(mail: Record<string, unknown>): Promise<unknown>;
    close(): void;
  };
}

/** How long to wait for the SMTP server to connect, greet and answer before giving up and retrying later. */
const SMTP_TIMEOUT_MS = 20_000;

/** Loads `nodemailer` only when an SMTP channel sends, so the package stays optional for everyone else. */
async function loadMailer(): Promise<Mailer> {
  try {
    // The comments keep bundlers from resolving the package at build time, so a project without it still builds.
    const loaded = (await import(/* webpackIgnore: true */ /* @vite-ignore */ "nodemailer")) as { default?: Mailer } & Mailer;
    return loaded.default ?? loaded;
  } catch (error) {
    // Only a package that is not installed gets this message. Any other failure is shown as it is.
    const code = (error as { code?: string } | null)?.code;
    if (code === "ERR_MODULE_NOT_FOUND" || code === "MODULE_NOT_FOUND" || /cannot find (module|package)/i.test(String((error as Error)?.message))) {
      throw new Error('Sending by SMTP needs the "nodemailer" package. Install it in your app with `npm install nodemailer` (or pnpm, yarn or bun).');
    }
    throw error;
  }
}

/** Sends through an SMTP server. Needs the optional `nodemailer` package and a runtime that can open TCP connections. */
export async function sendSmtp(
  message: OutgoingMessage,
  options: { from: string },
  smtp: Omit<SmtpSettings, "pass">,
  pass: string | undefined,
): Promise<void> {
  const mailer = await loadMailer();
  const transport = mailer.createTransport({
    host: smtp.host,
    port: smtp.port ?? (smtp.secure ? 465 : 587),
    secure: smtp.secure === true,
    ...(smtp.user ? { auth: { user: smtp.user, pass: pass ?? "" } } : {}),
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    socketTimeout: SMTP_TIMEOUT_MS,
  });
  try {
    await transport.sendMail({ from: options.from, to: message.to, subject: message.subject ?? "", ...emailBody(message) });
  } catch (error) {
    // The server's own words are useful ("535 Authentication failed") and carry no secret.
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`SMTP server ${smtp.host} refused the message: ${reason.replace(/\s+/g, " ").trim().slice(0, 300)}`);
  } finally {
    transport.close();
  }
}

/** Sends one email through whichever provider the channel is set up with. */
export async function sendEmailChannel(
  message: OutgoingMessage,
  options: EmailChannel,
  secret: string | undefined,
): Promise<void> {
  if (options.smtp) return sendSmtp(message, options, options.smtp, secret);
  if (!secret) throw new Error("This email channel has no Resend API key.");
  return sendEmail(message, options, secret);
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
      text: { body: plainBody(message) },
    }),
  });
  if (!response.ok) throw await failure("WhatsApp", response);
}

/** The message as one block of text: the subject on its own line first, when there is one. */
function plainText(message: OutgoingMessage, bold: (text: string) => string = (text) => text): string {
  const body = plainBody(message);
  return message.subject ? `${bold(message.subject)}\n${body}` : body;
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
  const body = JSON.stringify({ id: message.id, channel: message.channel, to: message.to, subject: message.subject, body: plainBody(message), meta: message.meta });
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  // Receivers verify this to know the call came from this app.
  if (secret) headers["X-Dyrected-Signature"] = `sha256=${await sign(secret, body)}`;
  const response = await fetch(options.url, { method: "POST", headers, body });
  if (!response.ok) throw await failure("The webhook", response);
}
