import type { RuleEvent } from "../rules.js";
import type { Channel } from "../types.js";
import { compileCondition, parseCondition, type ConditionDraft } from "./condition.js";
import { usableChannels, type Destination, type Doc, type Setup } from "./data.js";
import { CHANNEL_LABELS, TAKES_RECIPIENT, TAKES_SUBJECT } from "./kit.js";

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
}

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
});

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
    body: doc.body,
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
