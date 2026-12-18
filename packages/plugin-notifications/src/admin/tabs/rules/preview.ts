import { getJexlSyntaxError } from "@dyrected/core/jexl";
import { sanitizeEmailHtml } from "../../../shared/html.js";
import { runRule, type NotificationRule } from "../../../shared/rules.js";
import type { Doc } from "../../lib/data.js";
import { recipientOf, subjectOf, type Draft } from "./draft.js";
import { CHANNEL_LABELS, TAKES_RECIPIENT } from "../../components/kit.js";

/** What a rule would send. `mail` is set for an email, so it can be drawn like one. */
export type Preview = { tone: "good" | "warn" | "bad"; title: string; text?: string; mail?: { to: string; subject: string; html: string } };

/** What the rule would do for a real document, so a mistake shows before anything is sent. */
export function previewOf(draft: Draft, expression: string, sample: Doc | undefined): Preview {
  const syntax = expression ? getJexlSyntaxError(expression) : undefined;
  if (syntax) return { tone: "bad", title: "The condition cannot be read", text: syntax };
  const isMail = draft.channel === "email";
  // With nothing to try it on, an email still shows what it will look like, with the fields left as they are written.
  if (!sample) {
    const title = `No ${draft.collection} document to try this on yet`;
    if (!isMail) return { tone: "warn", title, text: "Create one and the preview appears here." };
    return { tone: "warn", title: `${title}. The fields show as they are written.`, mail: { to: recipientOf(draft), subject: subjectOf(draft), html: sanitizeEmailHtml(draft.body) } };
  }
  const rule: NotificationRule = { name: draft.name || "Preview", collection: draft.collection, on: draft.on, channel: draft.channel, to: recipientOf(draft), body: draft.body, ...(draft.format === "html" ? { format: "html" as const } : {}), ...(expression ? { when: expression } : {}), ...(subjectOf(draft) ? { subject: subjectOf(draft) } : {}) };
  // The preview shows how the text fills in. For an update there is no earlier version to compare with, so it treats the document as unchanged-from-before only for the text.
  const outcome = runRule({ ...rule, when: undefined }, { collection: draft.collection, event: draft.on, doc: sample, previous: sample });
  if (outcome.status === "error") {
    // An email that is only missing its address is still worth showing, so the person sees what they are writing.
    if (isMail && outcome.format === "html" && outcome.body.trim()) {
      return { tone: outcome.to ? "bad" : "warn", title: outcome.to ? outcome.error : "Add an address to send it.", mail: { to: outcome.to, subject: outcome.subject ?? "", html: outcome.body } };
    }
    return { tone: "bad", title: "This would not send", text: outcome.error };
  }
  if (outcome.status === "skip") return { tone: "warn", title: "Nothing to preview" };
  if (isMail && outcome.format === "html") return { tone: "good", title: `For your latest ${draft.collection} document`, mail: { to: outcome.to, subject: outcome.subject ?? "", html: outcome.body } };
  const header = `${TAKES_RECIPIENT[draft.channel] ? "To" : "Through"}: ${outcome.to}${outcome.subject ? `\nSubject: ${outcome.subject}` : ""}`;
  return { tone: "good", title: `For your latest ${draft.collection} document`, text: `${header}\n\n${outcome.body}` };
}

