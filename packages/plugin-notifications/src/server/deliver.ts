import type { ServerCallOptions, ServerClient, ServerCollection } from "@dyrected/core";
import type { OutgoingMessage } from "./channels/index.js";
import type { MessageFormat } from "../shared/rules.js";
import type { NotificationMessage } from "../shared/types.js";

export const MESSAGES = "notifications_messages";

/** The outbox, typed. The server client is keyed by slug, and a plugin cannot know the app's slugs. */
function messages(server: ServerClient): ServerCollection<NotificationMessage> {
  return server.collection(MESSAGES) as unknown as ServerCollection<NotificationMessage>;
}

/** A message left `sending` this long ago was interrupted, so it is tried again. */
const STALE_SENDING_MS = 10 * 60 * 1000;
const MAX_BACKOFF_MS = 60 * 60 * 1000;

export interface DeliverOptions {
  maxAttempts: number;
  /** Sends one message. Throw to mark the attempt as failed. */
  send: (message: OutgoingMessage) => Promise<void>;
  now?: Date;
  /** Most messages handled per run. */
  batch?: number;
}

export interface DeliverResult {
  sent: number;
  retrying: number;
  failed: number;
}

/** One minute, doubling each attempt, for at most an hour. */
export function backoffMs(attempts: number): number {
  return Math.min(60_000 * 2 ** Math.max(0, attempts - 1), MAX_BACKOFF_MS);
}

function isDue(message: NotificationMessage, now: Date): boolean {
  if (message.status === "sending") {
    return !!message.updatedAt && now.getTime() - new Date(message.updatedAt).getTime() > STALE_SENDING_MS;
  }
  return !message.nextAttemptAt || new Date(message.nextAttemptAt).getTime() <= now.getTime();
}

/**
 * Sends the messages that are due. Delivery is at least once: a run that stops between sending and
 * saving the result will send that message again, so receivers should tolerate a repeat.
 */
export async function deliverPending(server: ServerClient, options: DeliverOptions): Promise<DeliverResult> {
  const now = options.now ?? new Date();
  const outbox = messages(server);
  const trusted = { overrideAccess: true };
  const result: DeliverResult = { sent: 0, retrying: 0, failed: 0 };

  const waiting = await outbox.find(
    { where: { status: { in: ["pending", "sending"] } }, sort: "createdAt", limit: options.batch ?? 50, depth: 0 },
    trusted,
  );

  for (const message of waiting.docs.filter((doc) => isDue(doc, now))) {
    const attempts = (message.attempts ?? 0) + 1;
    await outbox.update(message.id, { status: "sending", attempts }, trusted);
    try {
      await options.send({
        id: message.id,
        channel: message.channel,
        destination: message.destination,
        to: message.to,
        subject: message.subject,
        body: message.body,
        format: message.format,
        externalTemplateId: message.externalTemplateId,
        templateVariables: message.templateVariables,
        meta: message.meta,
      });
      await outbox.update(message.id, { status: "sent", sentAt: now.toISOString(), lastError: null, nextAttemptAt: null }, trusted);
      result.sent++;
    } catch (error) {
      const lastError = error instanceof Error ? error.message : String(error);
      if (attempts >= options.maxAttempts) {
        await outbox.update(message.id, { status: "failed", lastError, nextAttemptAt: null }, trusted);
        result.failed++;
      } else {
        const nextAttemptAt = new Date(now.getTime() + backoffMs(attempts)).toISOString();
        await outbox.update(message.id, { status: "pending", lastError, nextAttemptAt }, trusted);
        result.retrying++;
      }
    }
  }
  return result;
}

export interface EnqueueInput {
  channel: NotificationMessage["channel"];
  /** The name of a saved channel to send through. Leave it out for the channel set in code, or the first one saved. */
  destination?: string;
  to: string;
  subject?: string;
  body: string;
  /** `"text"` (default), `"rich"` (basic HTML), `"html"` (branded email HTML), or `"template"` (external template). */
  format?: MessageFormat;
  /** External provider template ID when `format` is `"template"`. */
  externalTemplateId?: string;
  /** Variables passed alongside `externalTemplateId`. */
  templateVariables?: Record<string, unknown>;
  /** Anything you want back later, for example the order the message is about. Sent to webhooks. */
  meta?: unknown;
  /** Which rule made this message, shown in the delivery log. */
  rule?: string;
  /**
   * Records the message as `failed` with this reason and never sends it. Rules use it when they matched
   * but could not build a usable message, so the mistake is visible in the log.
   */
  failure?: string;
}

/**
 * Queues a message for delivery. The `notifications:deliver` task sends it within a minute.
 *
 * @example
 * // Your own client for trusted code: it must allow overrideAccess to skip access rules.
 * const server = createServerClient(config, { allowOverrideAccess: true });
 * await enqueueNotification(server, { channel: "email", to: "ada@example.com", subject: "Welcome", body: "Hi Ada" }, { overrideAccess: true });
 */
export async function enqueueNotification(
  server: ServerClient,
  message: EnqueueInput,
  call: ServerCallOptions = {},
): Promise<NotificationMessage> {
  const { failure, ...fields } = message;
  const state = failure ? { status: "failed" as const, lastError: failure } : { status: "pending" as const };
  return messages(server).create({ ...fields, ...state, attempts: 0 }, call);
}
