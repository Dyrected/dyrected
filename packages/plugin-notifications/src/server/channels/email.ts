import { htmlToText, sanitizeEmailHtml } from "../../shared/html.js";
import type { EmailChannel, SmtpSettings } from "../../shared/types.js";
import { failure, type OutgoingMessage } from "./message.js";

/** The body of an email: both the HTML and its plain-text copy for an HTML message, and just the text otherwise. */
function emailBody(message: OutgoingMessage): { text: string; html?: string } {
  if (message.format !== "html") return { text: message.body };
  const html = sanitizeEmailHtml(message.body);
  return { text: htmlToText(html), html };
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

/**
 * The package name is held in a variable on purpose. A literal `import("nodemailer")` is resolved and inlined by
 * esbuild, which is what `dyrected bundle` uses, and that pulls Node's net, tls and fs into the bundle and makes
 * the whole plugin fail Cloud's compatibility check even when no SMTP channel is configured. The webpack and Vite
 * comments below cover the other bundlers.
 */
const MAILER_PACKAGE = "nodemailer";

/** Loads `nodemailer` only when an SMTP channel sends, so the package stays optional for everyone else. */
async function loadMailer(): Promise<Mailer> {
  try {
    const loaded = (await import(/* webpackIgnore: true */ /* @vite-ignore */ MAILER_PACKAGE)) as { default?: Mailer } & Mailer;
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

