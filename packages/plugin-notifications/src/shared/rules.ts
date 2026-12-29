import { evaluateJexlSync, getJexlSyntaxError } from "@dyrected/core/jexl";
import { htmlToText, sanitizeEmailHtml } from "./html.js";
import { lengthProblem, parseRecipients, recipientProblem } from "./recipients.js";
import { invalidPlaceholders, renderTemplate } from "./template.js";
import type { Channel } from "./types.js";

export type RuleEvent = "create" | "update" | "delete";
export const RULE_EVENTS: RuleEvent[] = ["create", "update", "delete"];

export type MessageFormat = "text" | "rich" | "html" | "template";
export const MESSAGE_FORMATS: MessageFormat[] = ["text", "rich", "html", "template"];

/** True when a message body is HTML (either basic rich text or full email-safe HTML). */
export const isHtmlFormat = (format?: MessageFormat): boolean => format === "html" || format === "rich";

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
   * Leave it out to use the channel set in code, `config.email.send`, or the first one saved for this `channel`.
   */
  destination?: string;
  /** Who to send to, as a template. Email accepts multiple comma-separated addresses or an array of templates. */
  to: string | string[];
  /** Subject line, as a template. Used by email, Slack and Telegram. */
  subject?: string;
  /** The message, as a template. Optional when `format` is `"template"` and `template` is set. */
  body?: string;
  /**
   * - `"text"` (default): plain text.
   * - `"rich"`: basic formatted HTML from the rich text editor (email only).
   * - `"html"`: branded email-safe HTML with tables and inline styles (email only).
   * - `"template"`: renders a template stored in Dyrected's `__email_templates` collection (email only).
   */
  format?: MessageFormat;
  /** Purpose key of an entry in `__email_templates` when `format` is `"template"`. */
  template?: string;
  /** Optional `collectionSlug` scope for `__email_templates` lookup (defaults to the rule's `collection`, then `"*"`). */
  templateCollection?: string;
}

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
  | { status: "message"; channel: Channel; destination?: string; to: string; subject?: string; body: string; format?: MessageFormat; externalTemplateId?: string; templateVariables?: Record<string, unknown> }
  /** The rule matched but could not make a usable message. The reason is kept so it shows in the log. */
  | { status: "error"; error: string; channel: Channel; destination?: string; to: string; subject?: string; body: string; format?: MessageFormat };

/** Resolved `__email_templates` document passed in when running template-based rules. */
export interface ResolvedEmailTemplate {
  format?: "html" | "external_template";
  subject?: string;
  rawHtml?: string;
  externalTemplateId?: string | number;
  variables?: Record<string, unknown>;
}

/** The events a rule reacts to, as a list. */
export function eventsOf(rule: Pick<NotificationRule, "on">): RuleEvent[] {
  return Array.isArray(rule.on) ? rule.on : [rule.on];
}

/** The rules that watch this collection for this event. */
export function applicableRules<T extends Pick<NotificationRule, "collection" | "on">>(rules: T[], collection: string, event: RuleEvent): T[] {
  return rules.filter((rule) => rule.collection === collection && eventsOf(rule).includes(event));
}

/** Renders the `to` field into a normalized string (or list of email recipients). */
function resolveTo(rule: NotificationRule, scope: Record<string, unknown>): { display: string; list: string[] } {
  const rawList = Array.isArray(rule.to) ? rule.to.map((item) => renderTemplate(item, scope)) : [renderTemplate(rule.to, scope)];
  if (rule.channel === "email") {
    const list = parseRecipients(rawList);
    return { display: list.join(", "), list };
  }
  const single = (rawList[0] ?? "").trim();
  return { display: single, list: single ? [single] : [] };
}

/** Builds the scope object exposed to template interpolation. */
export function ruleScope(context: RuleContext): Record<string, unknown> {
  return {
    ...context.doc,
    doc: context.doc,
    previous: context.previous ?? {},
    user: context.user ?? null,
    event: context.event,
    collection: context.collection,
  };
}

function buildMessageForRecipient(
  rule: NotificationRule,
  to: string,
  subject: string | undefined,
  body: string,
  format: MessageFormat | undefined,
  external?: { externalTemplateId: string; templateVariables: Record<string, unknown> },
): RuleOutcome {
  const made = {
    channel: rule.channel,
    ...(rule.destination ? { destination: rule.destination } : {}),
    to,
    ...(subject ? { subject } : {}),
    body,
    ...(format ? { format } : {}),
    ...(external ? external : {}),
  };

  if (!external && !(isHtmlFormat(format) ? htmlToText(body) : body).trim()) {
    return { status: "error", error: "The message came out empty.", ...made };
  }
  const problem = recipientProblem(rule.channel, to) ?? lengthProblem(rule.channel, subject, body);
  if (problem) return { status: "error", error: to ? problem : `The recipient is empty. ${problem}`, ...made };
  return { status: "message", ...made };
}

function renderRuleContent(
  rule: NotificationRule,
  scope: Record<string, unknown>,
  resolvedTemplate?: ResolvedEmailTemplate,
): { subject?: string; body: string; format?: MessageFormat; external?: { externalTemplateId: string; templateVariables: Record<string, unknown> }; missingTemplate?: boolean } {
  const useTemplate = rule.channel === "email" && (rule.format === "template" || Boolean(rule.template));
  if (useTemplate) {
    if (!resolvedTemplate) {
      if (rule.body?.trim()) {
        const subject = rule.subject ? renderTemplate(rule.subject, scope) : undefined;
        return { subject, body: renderTemplate(rule.body, scope) };
      }
      return { subject: rule.subject ? renderTemplate(rule.subject, scope) : undefined, body: "", format: "template", missingTemplate: true };
    }
    const rawSubject = rule.subject?.trim() ? rule.subject : resolvedTemplate.subject;
    const subject = rawSubject ? renderTemplate(rawSubject, scope) : undefined;
    if (resolvedTemplate.format === "external_template" || resolvedTemplate.externalTemplateId !== undefined) {
      const vars: Record<string, unknown> = { ...(scope.doc as Record<string, unknown>) };
      if (resolvedTemplate.variables && typeof resolvedTemplate.variables === "object") {
        for (const [k, v] of Object.entries(resolvedTemplate.variables)) {
          vars[k] = typeof v === "string" ? renderTemplate(v, scope) : v;
        }
      }
      return {
        subject,
        body: "",
        format: "template",
        external: {
          externalTemplateId: String(resolvedTemplate.externalTemplateId ?? ""),
          templateVariables: vars,
        },
      };
    }
    const html = sanitizeEmailHtml(renderTemplate(resolvedTemplate.rawHtml ?? "", scope, { escape: true }));
    return { subject, body: html, format: "html" };
  }

  const subject = rule.subject ? renderTemplate(rule.subject, scope) : undefined;
  const html = rule.channel === "email" && isHtmlFormat(rule.format);
  const body = html ? sanitizeEmailHtml(renderTemplate(rule.body ?? "", scope, { escape: true })) : renderTemplate(rule.body ?? "", scope);
  return { subject, body, ...(html ? { format: rule.format } : {}) };
}

/**
 * Runs one rule against a change and returns one outcome per unique recipient.
 * Email rules with multiple addresses fan out so each recipient gets its own delivery log entry.
 */
export function runRuleAll(rule: NotificationRule, context: RuleContext, resolvedTemplate?: ResolvedEmailTemplate): RuleOutcome[] {
  const scope = ruleScope(context);
  if (rule.when && !evaluateJexlSync(rule.when, scope)) return [{ status: "skip" }];

  const { display, list } = resolveTo(rule, scope);
  const content = renderRuleContent(rule, scope, resolvedTemplate);

  if (content.missingTemplate) {
    return [{
      status: "error",
      error: `Email template "${rule.template}" was not found or is inactive in Email Templates.`,
      channel: rule.channel,
      ...(rule.destination ? { destination: rule.destination } : {}),
      to: display,
      ...(content.subject ? { subject: content.subject } : {}),
      body: "",
      format: "template",
    }];
  }

  if (list.length === 0) {
    return [buildMessageForRecipient(rule, "", content.subject, content.body, content.format, content.external)];
  }
  return list.map((recipient) => buildMessageForRecipient(rule, recipient, content.subject, content.body, content.format, content.external));
}

/** Runs one rule against a change and returns a single combined outcome (for previews and backwards compatibility). */
export function runRule(rule: NotificationRule, context: RuleContext, resolvedTemplate?: ResolvedEmailTemplate): RuleOutcome {
  const scope = ruleScope(context);
  if (rule.when && !evaluateJexlSync(rule.when, scope)) return { status: "skip" };
  const { display } = resolveTo(rule, scope);
  const content = renderRuleContent(rule, scope, resolvedTemplate);
  if (content.missingTemplate) {
    return {
      status: "error",
      error: `Email template "${rule.template}" was not found or is inactive in Email Templates.`,
      channel: rule.channel,
      ...(rule.destination ? { destination: rule.destination } : {}),
      to: display,
      ...(content.subject ? { subject: content.subject } : {}),
      body: "",
      format: "template",
    };
  }
  return buildMessageForRecipient(rule, display, content.subject, content.body, content.format, content.external);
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
  const toText = Array.isArray(rule.to) ? rule.to.join(", ") : rule.to;
  if (!toText?.trim()) problems.push("It needs a recipient (`to`).");
  const usesTemplate = rule.format === "template" || Boolean(rule.template?.trim());
  if (rule.format === "template" && !rule.template?.trim()) {
    problems.push("Choose an email template.");
  }
  if (!usesTemplate && !rule.body?.trim()) problems.push("It needs a message (`body`).");
  if (rule.format !== undefined && !MESSAGE_FORMATS.includes(rule.format)) {
    problems.push('"format" must be "text", "rich", "html", or "template".');
  }
  if (rule.format !== undefined && rule.format !== "text" && rule.channel !== "email") {
    problems.push('Only email can send HTML or use email templates. Use format "text" for other channels.');
  }
  const toTemplates = Array.isArray(rule.to) ? rule.to : [rule.to];
  for (const entry of toTemplates) {
    const bad = entry ? invalidPlaceholders(entry) : [];
    if (bad.length > 0) problems.push(`"to" has placeholders that are not a plain path: ${bad.map((path) => `{{ ${path} }}`).join(", ")}.`);
  }
  for (const [field, value] of [["subject", rule.subject], ["body", rule.body]] as const) {
    const bad = value ? invalidPlaceholders(value) : [];
    if (bad.length > 0) problems.push(`"${field}" has placeholders that are not a plain path: ${bad.map((path) => `{{ ${path} }}`).join(", ")}.`);
  }
  return problems;
}
