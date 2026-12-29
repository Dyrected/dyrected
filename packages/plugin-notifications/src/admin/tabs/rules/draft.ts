import { htmlToText, textToHtml } from "../../../shared/html.js";
import { isHtmlFormat, type MessageFormat, type RuleEvent } from "../../../shared/rules.js";
import type { Channel } from "../../../shared/types.js";
import { compileCondition, parseCondition, type ConditionDraft } from "./condition.js";
import { usableChannels, type Destination, type Doc, type Setup } from "../../lib/data.js";
import { CHANNEL_LABELS, TAKES_RECIPIENT, TAKES_SUBJECT } from "../../components/kit.js";

/** A rule as the forms edit it. Saving it turns it into what the rules collection stores. */
export interface Draft {
  id?: string;
  name: string;
  enabled: boolean;
  collection: string;
  on: RuleEvent;
  condition: ConditionDraft;
  channel: Channel;
  /** Name of the saved channel to send through. Empty means the one set in code or `config.email`. */
  destination: string;
  to: string;
  subject: string;
  body: string;
  /**
   * Email supports `"text"`, `"rich"` (basic rich text editor), `"html"` (branded email-safe HTML),
   * and `"template"` (an entry from `__email_templates`). Every other channel uses `"text"`.
   */
  format: MessageFormat;
  /** Selected `__email_templates` purpose key when `format === "template"`. */
  template: string;
  /** Optional `collectionSlug` scope for the selected template. */
  templateCollection: string;
}

/** The default format for a channel when creating a new rule. */
export const formatFor = (channel: Channel): MessageFormat => (channel === "email" ? "rich" : "text");

export const blank = (collection: string, through: Destination | undefined): Draft => ({
  name: "",
  enabled: true,
  collection,
  on: "create",
  condition: { mode: "always" },
  channel: through?.channel ?? "email",
  destination: through?.destination ?? "",
  to: "",
  subject: "",
  body: "",
  format: formatFor(through?.channel ?? "email"),
  template: "",
  templateCollection: "",
});

/**
 * Switches a draft's message format while preserving what the user already typed.
 * Moving between `"rich"` and `"html"` keeps the markup intact.
 */
export function withFormat(draft: Draft, format: MessageFormat): Draft {
  if (format === draft.format) return draft;
  if (format === "template") return { ...draft, format };
  const fromHtml = isHtmlFormat(draft.format);
  const toHtml = isHtmlFormat(format);
  const body = fromHtml === toHtml ? draft.body : toHtml ? textToHtml(draft.body) : htmlToText(draft.body);
  return { ...draft, format, body };
}

/**
 * The draft sent through another channel. Moving away from email drops email-only formats to `"text"`.
 */
export function throughChannel(draft: Draft, channel: Channel, destination: string): Draft {
  if (channel !== "email") {
    const body = isHtmlFormat(draft.format) ? htmlToText(draft.body) : draft.body;
    return { ...draft, channel, destination, format: "text", body, template: "", templateCollection: "" };
  }
  const format = draft.channel === "email" ? draft.format : formatFor("email");
  const body = draft.channel === "email" ? draft.body : format === "text" ? draft.body : textToHtml(draft.body);
  return { ...draft, channel, destination, format, body };
}

export function fromDoc(doc: Doc, setup: Setup): Draft {
  // A rule saved before channels had names has no destination. Show the one it would use, so the select is never blank.
  const options = usableChannels(setup);
  const fallback = doc.destination ? undefined : options.find((entry) => entry.channel === doc.channel);
  const fields = setup.collections.find((collection) => collection.slug === doc.collection)?.fields ?? [];
  const rawFormat = doc.format as MessageFormat | undefined;
  const format: MessageFormat =
    doc.channel !== "email"
      ? "text"
      : rawFormat === "text" || rawFormat === "rich" || rawFormat === "html" || rawFormat === "template"
        ? rawFormat
        : doc.template
          ? "template"
          : "text";
  return {
    id: doc.id,
    name: doc.name,
    enabled: doc.enabled !== false,
    collection: doc.collection,
    on: doc.on,
    condition: parseCondition(doc.when ?? "", doc.on, fields),
    channel: doc.channel,
    destination: doc.destination ?? fallback?.destination ?? "",
    to: Array.isArray(doc.to) ? doc.to.join(", ") : (doc.to ?? ""),
    subject: doc.subject ?? "",
    format,
    body: doc.body ?? "",
    template: typeof doc.template === "string" ? doc.template : "",
    templateCollection: typeof doc.templateCollection === "string" ? doc.templateCollection : "",
  };
}

/** Who the message is addressed to. Slack and webhook messages have nobody to address, so the channel's name stands in. */
export function recipientOf(draft: Draft): string {
  return TAKES_RECIPIENT[draft.channel] ? draft.to.trim() : draft.destination || CHANNEL_LABELS[draft.channel];
}

export const subjectOf = (draft: Draft): string => (TAKES_SUBJECT[draft.channel] ? draft.subject : "");

/** What the rules collection stores for a draft. Fields the channel or format does not use are cleared. */
export function valuesOf(draft: Draft, fields: Array<{ name: string; type?: string }>) {
  const { id: _id, condition, ...rest } = draft;
  return {
    ...rest,
    to: recipientOf(draft),
    subject: subjectOf(draft),
    template: draft.format === "template" ? draft.template.trim() : "",
    templateCollection: draft.format === "template" ? draft.templateCollection.trim() : "",
    when: compileCondition(condition, draft.on, fields),
  };
}
