import { getJexlSyntaxError } from "@dyrected/core";
import { runRule, type NotificationRule } from "../rules.js";
import type { Doc } from "./data.js";
import { recipientOf, subjectOf, type Draft } from "./draft.js";
import { CHANNEL_LABELS, TAKES_RECIPIENT } from "./kit.js";

export type Preview = { tone: "good" | "warn" | "bad"; title: string; text?: string };

/** What the rule would do for a real document, so a mistake shows before anything is sent. */
export function previewOf(draft: Draft, expression: string, sample: Doc | undefined): Preview {
  const syntax = expression ? getJexlSyntaxError(expression) : undefined;
  if (syntax) return { tone: "bad", title: "The condition cannot be read", text: syntax };
  if (!sample) return { tone: "warn", title: `No ${draft.collection} document to try this on yet`, text: "Create one and the preview appears here." };
  const rule: NotificationRule = { name: draft.name || "Preview", collection: draft.collection, on: draft.on, channel: draft.channel, to: recipientOf(draft), body: draft.body, ...(expression ? { when: expression } : {}), ...(subjectOf(draft) ? { subject: subjectOf(draft) } : {}) };
  // The preview shows how the text fills in. For an update there is no earlier version to compare with, so it treats the document as unchanged-from-before only for the text.
  const outcome = runRule({ ...rule, when: undefined }, { collection: draft.collection, event: draft.on, doc: sample, previous: sample });
  if (outcome.status === "error") return { tone: "bad", title: "This would not send", text: outcome.error };
  if (outcome.status === "skip") return { tone: "warn", title: "Nothing to preview" };
  const header = `${TAKES_RECIPIENT[draft.channel] ? "To" : "Through"}: ${outcome.to}${outcome.subject ? `\nSubject: ${outcome.subject}` : ""}`;
  return { tone: "good", title: `For your latest ${draft.collection} document`, text: `${header}\n\n${outcome.body}` };
}

