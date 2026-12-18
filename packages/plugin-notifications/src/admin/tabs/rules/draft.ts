import { htmlToText, textToHtml } from "../../../shared/html.js";
import type { MessageFormat, RuleEvent } from "../../../shared/rules.js";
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
  /** Name of the saved channel to send through. Empty means the one set in code. */
  destination: string;
  to: string;
  subject: string;
  body: string;
  /** Email is written in basic HTML (bold, links, lists). Every other channel is plain text. */
  format: MessageFormat;
}

/** The format a channel's messages are written in. */
export const formatFor = (channel: Channel): MessageFormat => (channel === "email" ? "html" : "text");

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
});

/**
 * The draft sent through another channel. A message written for email is HTML and one for chat is plain text,
 * so the words are carried over in the new format and nothing typed is lost.
 */
export function throughChannel(draft: Draft, channel: Channel, destination: string): Draft {
  const format = formatFor(channel);
  const body = format === draft.format ? draft.body : format === "html" ? textToHtml(draft.body) : htmlToText(draft.body);
  return { ...draft, channel, destination, format, body };
}

export function fromDoc(doc: Doc, setup: Setup): Draft {
  // A rule saved before channels had names has no destination. Show the one it would use, so the select is never blank.
  const options = usableChannels(setup);
  const fallback = doc.destination ? undefined : options.find((entry) => entry.channel === doc.channel);
  const fields = setup.collections.find((collection) => collection.slug === doc.collection)?.fields ?? [];
  return {
    id: doc.id,
    name: doc.name,
    enabled: doc.enabled !== false,
    collection: doc.collection,
    on: doc.on,
    condition: parseCondition(doc.when ?? "", doc.on, fields),
    channel: doc.channel,
    destination: doc.destination ?? fallback?.destination ?? "",
    to: doc.to,
    subject: doc.subject ?? "",
    // A message saved as plain text opens in the editor as paragraphs, and is saved as HTML from then on.
    format: formatFor(doc.channel),
    body: doc.channel === "email" && doc.format !== "html" ? textToHtml(doc.body) : doc.body,
  };
}

/** Who the message is addressed to. Slack and webhook messages have nobody to address, so the channel's name stands in. */
export function recipientOf(draft: Draft): string {
  return TAKES_RECIPIENT[draft.channel] ? draft.to.trim() : draft.destination || CHANNEL_LABELS[draft.channel];
}

export const subjectOf = (draft: Draft): string => (TAKES_SUBJECT[draft.channel] ? draft.subject : "");


/** What the rules collection stores for a draft. Fields the channel does not use are left empty, so switching channels leaves nothing stale. */
export function valuesOf(draft: Draft, fields: Array<{ name: string; type?: string }>) {
  const { id: _id, condition, ...rest } = draft;
  return { ...rest, to: recipientOf(draft), subject: subjectOf(draft), when: compileCondition(condition, draft.on, fields) };
}
