import { evaluateJexlSync, getJexlSyntaxError } from "@dyrected/core/jexl";
import { htmlToText, sanitizeEmailHtml } from "./html.js";
import { lengthProblem, recipientProblem } from "./recipients.js";
import { invalidPlaceholders, renderTemplate } from "./template.js";
import type { Channel } from "./types.js";

export type RuleEvent = "create" | "update" | "delete";
export const RULE_EVENTS: RuleEvent[] = ["create", "update", "delete"];

/**
 * Sends a message when something happens to a document.
 *
 * Text fields are templates: `{{ doc.email }}` is filled from the document that changed. `previous` is
 * the document before an update, and `user` is who made the change.
 */
export interface NotificationRule {
  /** Shown in the delivery log, so name it for what it does, for example `"Order confirmation"`. */
  name: string;
  /** The collection to watch. */
  collection: string;
  /** What to react to. One event, or a list. */
  on: RuleEvent | RuleEvent[];
  /**
   * Only send when this is true, written as a JEXL expression over `doc`, `previous`, `user` and `event`.
   * For example `doc.status == 'paid' && previous.status != 'paid'` sends once, when an order becomes paid.
   */
  when?: string;
  channel: Channel;
  /**
   * Which saved channel to send through, by the name it has on the Channels tab, for example `"Orders webhook"`.
   * Leave it out to use the channel set in code, or the first one saved for this `channel`.
   */
  destination?: string;
  /** Who to send to, as a template, for example `"{{ doc.email }}"`. */
  to: string;
  /** Subject line, as a template. Used by email, Slack and Telegram. */
  subject?: string;
  /** The message, as a template. */
  body: string;
  /**
   * `"html"` writes the message in basic HTML (bold, italic, underline, links, lists and paragraphs), which only
   * email can show. Placeholders are filled with escaped text, so a value from a form can never add tags.
   * Defaults to `"text"`.
   */
  format?: MessageFormat;
}

export type MessageFormat = "text" | "html";

/** What a rule sees when it runs. */
export interface RuleContext {
  collection: string;
  event: RuleEvent;
  doc: Record<string, unknown>;
  previous?: Record<string, unknown>;
  user?: unknown;
}

export type RuleOutcome =
  | { status: "skip" }
  | { status: "message"; channel: Channel; destination?: string; to: string; subject?: string; body: string; format?: MessageFormat }
  /** The rule matched but could not make a usable message. The reason is kept so it shows in the log. */
  | { status: "error"; error: string; channel: Channel; destination?: string; to: string; subject?: string; body: string; format?: MessageFormat };

/** The events a rule reacts to, as a list. */
export function eventsOf(rule: Pick<NotificationRule, "on">): RuleEvent[] {
  return Array.isArray(rule.on) ? rule.on : [rule.on];
}

/** The rules that watch this collection for this event. */
export function applicableRules<T extends Pick<NotificationRule, "collection" | "on">>(rules: T[], collection: string, event: RuleEvent): T[] {
  return rules.filter((rule) => rule.collection === collection && eventsOf(rule).includes(event));
}

/** Runs one rule against a change and says what to do about it. */
export function runRule(rule: NotificationRule, context: RuleContext): RuleOutcome {
  const scope = { doc: context.doc, previous: context.previous ?? {}, user: context.user ?? null, event: context.event, collection: context.collection };
  if (rule.when && !evaluateJexlSync(rule.when, scope)) return { status: "skip" };

  const to = renderTemplate(rule.to, scope).trim();
  const subject = rule.subject ? renderTemplate(rule.subject, scope) : undefined;
  const html = rule.format === "html" && rule.channel === "email";
  const body = html ? sanitizeEmailHtml(renderTemplate(rule.body, scope, { escape: true })) : renderTemplate(rule.body, scope);
  const made = { channel: rule.channel, ...(rule.destination ? { destination: rule.destination } : {}), to, ...(subject ? { subject } : {}), body, ...(html ? { format: "html" as const } : {}) };

  if (!(html ? htmlToText(body) : body).trim()) return { status: "error", error: "The message came out empty.", ...made };
  const problem = recipientProblem(rule.channel, to) ?? lengthProblem(rule.channel, subject, body);
  if (problem) return { status: "error", error: to ? problem : `The recipient is empty. ${problem}`, ...made };
  return { status: "message", ...made };
}

/**
 * Checks a rule the way it will be used and returns what is wrong with it, in plain words. Run it when a
 * rule is declared or saved, so a mistake is reported then and not as a rule that never fires.
 *
 * @param known The collections that exist, and the channels that are switched on.
 */
export function ruleProblems(rule: NotificationRule, known: { collections: string[]; channels: Channel[] }): string[] {
  const problems: string[] = [];
  if (!rule.name?.trim()) problems.push("It needs a name.");
  if (!known.collections.includes(rule.collection)) {
    problems.push(`The collection "${rule.collection}" does not exist. Collections: ${known.collections.join(", ") || "none"}.`);
  } else if (rule.collection.startsWith("notifications_") || rule.collection.startsWith("__")) {
    problems.push("A rule cannot watch the notifications collections or system collections.");
  }
  const events = eventsOf(rule);
  if (events.length === 0 || events.some((event) => !RULE_EVENTS.includes(event))) {
    problems.push(`"on" must be ${RULE_EVENTS.map((event) => `"${event}"`).join(", ")}, or a list of them.`);
  }
  if (rule.when) {
    const error = getJexlSyntaxError(rule.when);
    if (error) problems.push(`The "when" condition cannot be read: ${error}`);
  }
  if (!known.channels.includes(rule.channel)) {
    problems.push(`The channel "${rule.channel}" is not set up. Set up: ${known.channels.join(", ") || "none"}.`);
  }
  if (!rule.to?.trim()) problems.push("It needs a recipient (`to`).");
  if (!rule.body?.trim()) problems.push("It needs a message (`body`).");
  if (rule.format !== undefined && rule.format !== "text" && rule.format !== "html") problems.push('"format" must be "text" or "html".');
  if (rule.format === "html" && rule.channel !== "email") problems.push("Only email can send HTML. Use format \"text\" for other channels.");
  for (const [field, value] of [["to", rule.to], ["subject", rule.subject], ["body", rule.body]] as const) {
    const bad = value ? invalidPlaceholders(value) : [];
    if (bad.length > 0) problems.push(`"${field}" has placeholders that are not a plain path: ${bad.map((path) => `{{ ${path} }}`).join(", ")}.`);
  }
  return problems;
}
