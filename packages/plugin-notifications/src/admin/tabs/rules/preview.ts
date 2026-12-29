import { getJexlSyntaxError } from "@dyrected/core/jexl";
import { sanitizeEmailHtml } from "../../../shared/html.js";
import { isHtmlFormat, runRule, type NotificationRule, type ResolvedEmailTemplate } from "../../../shared/rules.js";
import type { EmailTemplateSummary } from "../../../shared/types.js";
import type { Doc } from "../../lib/data.js";
import { recipientOf, subjectOf, type Draft } from "./draft.js";
import { TAKES_RECIPIENT } from "../../components/kit.js";

/** What a rule would send. `mail` is set for an email, so it can be drawn like one. */
export type Preview = { tone: "good" | "warn" | "bad"; title: string; text?: string; mail?: { to: string; subject: string; html?: string; body?: string } };

function findTemplate(templates: EmailTemplateSummary[], draft: Draft): ResolvedEmailTemplate | undefined {
  if (draft.format !== "template" || !draft.template) return undefined;
  const scope = draft.templateCollection || draft.collection;
  const match =
    templates.find((item) => item.purpose === draft.template && item.collectionSlug === scope) ??
    templates.find((item) => item.purpose === draft.template && item.collectionSlug === "*");
  if (!match) return undefined;
  return {
    format: match.format,
    subject: match.subject,
    rawHtml: match.rawHtml,
    externalTemplateId: match.externalTemplateId,
  };
}

/** What the rule would do for a real document, so a mistake shows before anything is sent. */
export function previewOf(draft: Draft, expression: string, sample: Doc | undefined, templates: EmailTemplateSummary[] = []): Preview {
  const syntax = expression ? getJexlSyntaxError(expression) : undefined;
  if (syntax) return { tone: "bad", title: "The condition cannot be read", text: syntax };
  const isMail = draft.channel === "email";
  const resolved = findTemplate(templates, draft);
  const to = recipientOf(draft);
  const subject = subjectOf(draft) || resolved?.subject || "";

  if (draft.format === "template" && !draft.template) {
    return { tone: "warn", title: "Choose an email template", text: "Select a saved template from Email Templates to preview it." };
  }
  if (draft.format === "template" && resolved?.format === "external_template") {
    return {
      tone: "good",
      title: `External provider template "${resolved.externalTemplateId}"`,
      text: `To: ${to || "—"}${subject ? `\nSubject: ${subject}` : ""}\n\nRendered by your email provider using the document fields as variables.`,
    };
  }

  // With nothing to try it on, an email still shows what it will look like, with the fields left as they are written.
  if (!sample) {
    const title = `No ${draft.collection} document to try this on yet`;
    if (!isMail) return { tone: "warn", title, text: "Create one and the preview appears here." };
    if (draft.format === "template") {
      if (!resolved) return { tone: "bad", title: `Template "${draft.template}" not found`, text: "Create or activate it under Email Templates." };
      return { tone: "warn", title: `${title}. The fields show as they are written.`, mail: { to, subject, html: sanitizeEmailHtml(resolved.rawHtml ?? "") } };
    }
    if (isHtmlFormat(draft.format)) {
      return { tone: "warn", title: `${title}. The fields show as they are written.`, mail: { to, subject, html: sanitizeEmailHtml(draft.body) } };
    }
    return { tone: "warn", title: `${title}. The fields show as they are written.`, mail: { to, subject, body: draft.body } };
  }

  const rule: NotificationRule = {
    name: draft.name || "Preview",
    collection: draft.collection,
    on: draft.on,
    channel: draft.channel,
    to,
    body: draft.body,
    format: draft.format,
    ...(draft.format === "template" ? { template: draft.template, templateCollection: draft.templateCollection || undefined } : {}),
    ...(expression ? { when: expression } : {}),
    ...(subjectOf(draft) ? { subject: subjectOf(draft) } : {}),
  };
  // The preview shows how the text fills in. For an update there is no earlier version to compare with, so it treats the document as unchanged-from-before only for the text.
  const outcome = runRule({ ...rule, when: undefined }, { collection: draft.collection, event: draft.on, doc: sample, previous: sample }, resolved);
  if (outcome.status === "error") {
    if (isMail && isHtmlFormat(outcome.format) && outcome.body.trim()) {
      return { tone: outcome.to ? "bad" : "warn", title: outcome.to ? outcome.error : "Add an address to send it.", mail: { to: outcome.to, subject: outcome.subject ?? "", html: outcome.body } };
    }
    if (isMail && outcome.format === "text" && outcome.body.trim()) {
      return { tone: outcome.to ? "bad" : "warn", title: outcome.to ? outcome.error : "Add an address to send it.", mail: { to: outcome.to, subject: outcome.subject ?? "", body: outcome.body } };
    }
    return { tone: "bad", title: "This would not send", text: outcome.error };
  }
  if (outcome.status === "skip") return { tone: "warn", title: "Nothing to preview" };
  if (isMail && isHtmlFormat(outcome.format)) return { tone: "good", title: `For your latest ${draft.collection} document`, mail: { to: outcome.to, subject: outcome.subject ?? "", html: outcome.body } };
  if (isMail) return { tone: "good", title: `For your latest ${draft.collection} document`, mail: { to: outcome.to, subject: outcome.subject ?? "", body: outcome.body } };
  const header = `${TAKES_RECIPIENT[draft.channel] ? "To" : "Through"}: ${outcome.to}${outcome.subject ? `\nSubject: ${outcome.subject}` : ""}`;
  return { tone: "good", title: `For your latest ${draft.collection} document`, text: `${header}\n\n${outcome.body}` };
}

