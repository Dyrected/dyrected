/** What every channel sends, and the helpers they share. */
import { htmlToText } from "../../shared/html.js";
import { isHtmlFormat, type MessageFormat } from "../../shared/rules.js";
import type { Channel } from "../../shared/types.js";

export interface OutgoingMessage {
  id: string;
  channel: Channel;
  /** The name of the saved channel to send through, when the message names one. */
  destination?: string;
  to: string;
  subject?: string;
  body: string;
  /** `"text"` (default), `"rich"` (basic HTML), `"html"` (branded email HTML), or `"template"` (external template). */
  format?: MessageFormat;
  /** External provider template ID when `format` is `"template"`. */
  externalTemplateId?: string;
  /** Interpolated variables sent with an external template. */
  templateVariables?: Record<string, unknown>;
  meta?: unknown;
}

/** Default wall-clock cap for outbound HTTP calls so a slow provider never stalls a save hook. */
export const PROVIDER_TIMEOUT_MS = 8_000;

/**
 * Calls `fetch` with a timeout that works in Node, edge runtimes, and bare V8 isolates.
 * Uses `AbortSignal.timeout` when available and falls back to `Promise.race`.
 */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number = PROVIDER_TIMEOUT_MS,
): Promise<Response> {
  const hasAbortTimeout = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function";
  if (hasAbortTimeout && !init.signal) {
    return fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      fetch(url, init),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Notification provider timed out after ${timeoutMs}ms.`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** The text of a failed response, trimmed, so a stored error is useful without being a data dump. */
export async function failure(service: string, response: Response): Promise<Error> {
  const text = (await response.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 300);
  return new Error(`${service} answered ${response.status}${text ? `: ${text}` : ""}`);
}

/** The body for a channel that cannot show formatting. A message that is HTML is turned into its words. */
export function plainBody(message: OutgoingMessage): string {
  return isHtmlFormat(message.format) ? htmlToText(message.body) : message.body;
}

/** The message as one block of text: the subject on its own line first, when there is one. */
export function plainText(message: OutgoingMessage, bold: (text: string) => string = (text) => text): string {
  const body = plainBody(message);
  return message.subject ? `${bold(message.subject)}\n${body}` : body;
}

