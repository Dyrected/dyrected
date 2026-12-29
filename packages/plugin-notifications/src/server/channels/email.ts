import { htmlToText, sanitizeEmailHtml } from "../../shared/html.js";
import { parseRecipients } from "../../shared/recipients.js";
import { isHtmlFormat } from "../../shared/rules.js";
import type { EmailChannel, SesSettings, SmtpSettings } from "../../shared/types.js";
import { failure, fetchWithTimeout, type OutgoingMessage } from "./message.js";

/** The body of an email: both the HTML and its plain-text copy for an HTML/rich message, and just the text otherwise. */
export function emailBody(message: OutgoingMessage): { text: string; html?: string } {
  if (!isHtmlFormat(message.format)) return { text: message.body };
  const html = sanitizeEmailHtml(message.body);
  return { text: htmlToText(html), html };
}

/** Sends through Resend's API. */
export async function sendEmail(
  message: OutgoingMessage,
  options: { from: string },
  apiKey: string,
): Promise<void> {
  if (message.externalTemplateId) {
    throw new Error(`Resend cannot send external provider template "${message.externalTemplateId}" directly. Switch the template to HTML in Email Templates, or send through Seamailer or config.email.send.`);
  }
  const recipients = parseRecipients(message.to);
  const response = await fetchWithTimeout("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: options.from, to: recipients, subject: message.subject ?? "", ...emailBody(message) }),
  });
  if (!response.ok) throw await failure("Resend", response);
}

/** Sends through Seamailer's transactional REST API. */
export async function sendSeamailer(
  message: OutgoingMessage,
  options: { from: string },
  apiKey: string,
): Promise<void> {
  const recipients = parseRecipients(message.to).map((email) => ({ email }));
  const payload = message.externalTemplateId
    ? {
        from: options.from,
        to: recipients,
        ...(message.subject ? { subject: message.subject } : {}),
        templateId: /^\d+$/.test(message.externalTemplateId) ? Number(message.externalTemplateId) : message.externalTemplateId,
        ...(message.templateVariables ? { variables: message.templateVariables } : {}),
      }
    : (() => {
        const body = emailBody(message);
        return {
          from: options.from,
          to: recipients,
          subject: message.subject ?? "",
          textPart: body.text,
          ...(body.html ? { htmlPart: body.html } : {}),
        };
      })();
  const response = await fetchWithTimeout("https://api.seamailer.app/v1.0/connect/v1.0/email/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw await failure("Seamailer", response);
}

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = "";
  for (let i = 0; i < view.length; i += 1) out += view[i].toString(16).padStart(2, "0");
  return out;
}

const UTF8 = new TextEncoder();

async function sha256Hex(input: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", UTF8.encode(input)));
}

async function hmacSha256(key: ArrayBuffer | Uint8Array, message: string): Promise<ArrayBuffer> {
  const raw = key instanceof Uint8Array ? new Uint8Array(key) : new Uint8Array(key);
  const cryptoKey = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", cryptoKey, UTF8.encode(message));
}

function amzDateNow(now = new Date()): { amzDate: string; dateStamp: string } {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

/** Sends through AWS SES v2 REST API using Web Crypto SigV4 (no AWS SDK or Node crypto required). */
export async function sendSes(
  message: OutgoingMessage,
  options: { from: string },
  ses: Omit<SesSettings, "secretAccessKey" | "sessionToken">,
  secretAccessKey: string,
  sessionToken?: string,
): Promise<void> {
  const host = `email.${ses.region}.amazonaws.com`;
  const path = "/v2/email/outbound-emails";
  const body = emailBody(message);
  const payload = JSON.stringify({
    FromEmailAddress: options.from,
    Destination: { ToAddresses: parseRecipients(message.to) },
    Content: {
      Simple: {
        Subject: { Data: message.subject ?? "", Charset: "UTF-8" },
        Body: {
          Text: { Data: body.text, Charset: "UTF-8" },
          ...(body.html ? { Html: { Data: body.html, Charset: "UTF-8" } } : {}),
        },
      },
    },
  });

  const { amzDate, dateStamp } = amzDateNow();
  const payloadHash = await sha256Hex(payload);

  const canonicalHeadersList: Array<[string, string]> = [
    ["content-type", "application/json"],
    ["host", host],
    ["x-amz-date", amzDate],
  ];
  if (sessionToken) canonicalHeadersList.push(["x-amz-security-token", sessionToken]);
  canonicalHeadersList.sort(([a], [b]) => a.localeCompare(b));

  const canonicalHeaders = canonicalHeadersList.map(([k, v]) => `${k}:${v}\n`).join("");
  const signedHeaders = canonicalHeadersList.map(([k]) => k).join(";");
  const canonicalRequest = ["POST", path, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");

  const credentialScope = `${dateStamp}/${ses.region}/ses/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, await sha256Hex(canonicalRequest)].join("\n");

  const kDate = await hmacSha256(UTF8.encode(`AWS4${secretAccessKey}`), dateStamp);
  const kRegion = await hmacSha256(kDate, ses.region);
  const kService = await hmacSha256(kRegion, "ses");
  const kSigning = await hmacSha256(kService, "aws4_request");
  const signature = toHex(await hmacSha256(kSigning, stringToSign));

  const authorization = `AWS4-HMAC-SHA256 Credential=${ses.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetchWithTimeout(`https://${host}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Amz-Date": amzDate,
      ...(sessionToken ? { "X-Amz-Security-Token": sessionToken } : {}),
      Authorization: authorization,
    },
    body: payload,
  });
  if (!response.ok) throw await failure("AWS SES", response);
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
    await transport.sendMail({ from: options.from, to: parseRecipients(message.to).join(", "), subject: message.subject ?? "", ...emailBody(message) });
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
  extraSecrets?: { sessionToken?: string },
): Promise<void> {
  if (options.ses) {
    if (!secret) throw new Error("This AWS SES email channel has no secret access key.");
    return sendSes(message, options, options.ses, secret, extraSecrets?.sessionToken);
  }
  if (options.smtp) return sendSmtp(message, options, options.smtp, secret);
  if (options.provider === "seamailer") {
    if (!secret) throw new Error("This email channel has no Seamailer API key.");
    return sendSeamailer(message, options, secret);
  }
  if (!secret) throw new Error("This email channel has no Resend API key.");
  return sendEmail(message, options, secret);
}
