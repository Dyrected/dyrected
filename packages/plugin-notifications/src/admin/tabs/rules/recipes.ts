import { escapeHtml } from "../../../shared/html.js";
import type { Channel } from "../../../shared/types.js";
import type { FieldInfo } from "./condition.js";
import type { CollectionInfo, Destination } from "../../lib/data.js";
import { blank, type Draft } from "./draft.js";

/**
 * The few things most people want from notifications, written as the sentence they would say. Each one turns a
 * couple of answers into an ordinary rule, so a rule made here can be opened and changed like any other.
 */
export type RecipeId = "submission" | "change" | "team";

export interface Recipe {
  id: RecipeId;
  title: string;
  /** One line that says what it does, in the words of someone who runs the business. */
  blurb: string;
  /** What has to be connected before it can work. */
  needs: "email" | "chat";
}

export const RECIPES: Recipe[] = [
  { id: "submission", title: "Email me about something new", blurb: "A new form message, booking or sign-up arrives, and I get an email.", needs: "email" },
  { id: "change", title: "Email someone when something changes", blurb: "A status or choice is changed, and the right person gets an email. For example, a booking is approved.", needs: "email" },
  { id: "team", title: "Tell the team chat when something arrives", blurb: "A new message, comment or order shows up in Slack, Telegram or WhatsApp.", needs: "chat" },
];

/** The chat channels a team recipe can use. Email goes to a person, so it is its own recipe. */
const CHAT: Channel[] = ["slack", "telegram", "whatsapp"];

/** Channels that are connected and can do what the recipe needs. Empty means a developer has to connect one first. */
export function channelsFor(recipe: Recipe, channels: Destination[]): Destination[] {
  return channels.filter((entry) => (recipe.needs === "email" ? entry.channel === "email" : CHAT.includes(entry.channel)));
}

/** "customerEmail" as "Customer email", for a field that gives no label. */
function humanize(name: string): string {
  const words = name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const fieldLabel = (field: FieldInfo): string => field.label ?? humanize(field.name);

/** Types that hold a structure or a file, which do not read as a line in a message. */
const NOT_TEXT = new Set(["richText", "blocks", "array", "group", "json", "upload", "relationship", "password", "row", "tabs", "collapsible"]);

/** The fields whose values read well in a message. */
function messageFields(fields: FieldInfo[]): FieldInfo[] {
  return fields.filter((field) => !NOT_TEXT.has(field.type ?? "text") && !field.name.startsWith("_"));
}

/** A few "Label: {{ doc.field }}" lines (or `| entries` for JSON fields like form submissions), so a message says what arrived. */
export function summaryOf(fields: FieldInfo[], limit = 6): string {
  const lines = messageFields(fields)
    .slice(0, limit)
    .map((field) => `${fieldLabel(field)}: {{ doc.${field.name} }}`);
  if (lines.length === 0) {
    const jsonField = fields.find((field) => field.type === "json");
    if (jsonField) return `{{ doc.${jsonField.name} | entries }}`;
  }
  return lines.join("\n");
}

/** The same lines as `summaryOf`, as paragraphs with the label in bold, for an email written in HTML. */
export function summaryHtmlOf(fields: FieldInfo[], limit = 6): string {
  const lines = messageFields(fields)
    .slice(0, limit)
    .map((field) => `<p><strong>${escapeHtml(fieldLabel(field))}:</strong> {{ doc.${field.name} }}</p>`);
  if (lines.length === 0) {
    const jsonField = fields.find((field) => field.type === "json");
    if (jsonField) return `{{ doc.${jsonField.name} | entries }}`;
  }
  return lines.join("");
}

/** Fields that probably hold an email address, best guess first. */
export function emailFieldsOf(fields: FieldInfo[]): FieldInfo[] {
  const typed = fields.filter((field) => field.type === "email");
  if (typed.length > 0) return typed;
  return fields.filter((field) => /e-?mail/i.test(field.name) && !NOT_TEXT.has(field.type ?? "text"));
}

/** Fields whose value can change in a way worth telling someone about: choices first, status-like names before the rest. */
export function changeFieldsOf(fields: FieldInfo[]): FieldInfo[] {
  const choices = fields.filter((field) => field.type === "select" || field.type === "radio" || field.type === "boolean" || /status|state/i.test(field.name));
  return [...choices].sort((a, b) => Number(/status|state/i.test(b.name)) - Number(/status|state/i.test(a.name)));
}

/** The choices a field can change to. A yes/no field offers yes and no, and a field with no list of choices has none. */
export function valuesOfField(field: FieldInfo | undefined): Array<{ value: string; label: string }> {
  if (!field) return [];
  if (field.options && field.options.length > 0) return field.options;
  return field.type === "boolean" ? [{ value: "true", label: "Yes" }, { value: "false", label: "No" }] : [];
}

/** The value to start the question with: the second choice when there is one, because the first is usually where it begins. */
export function startingValue(field: FieldInfo | undefined): string {
  const choices = valuesOfField(field);
  return (choices[1] ?? choices[0])?.value ?? "";
}

const through = (channel: Destination | undefined, draft: Draft): Draft => ({ ...draft, channel: channel?.channel ?? draft.channel, destination: channel?.destination ?? "" });

export interface SubmissionAnswers {
  collection: CollectionInfo;
  /** Where to send the email, usually the person's own address. */
  to: string;
  channel: Destination | undefined;
}

/** "Email me when something new is added." */
export function submissionDraft({ collection, to, channel }: SubmissionAnswers): Draft {
  return through(channel, {
    ...blank(collection.slug, channel),
    name: `Email me about a new ${collection.label}`,
    to,
    subject: `New ${collection.label}`,
    body: `<p>A new ${collection.label.toLowerCase()} was added.</p>${summaryHtmlOf(collection.fields)}`,
  });
}

export interface ChangeAnswers {
  collection: CollectionInfo;
  /** The field to watch, and the value that should trigger the email. */
  field: FieldInfo;
  value: string;
  /** Who gets the email: the address in a field of the record, or one fixed address. */
  to: { kind: "field"; field: string } | { kind: "address"; address: string };
  channel: Destination | undefined;
}

/** "Email someone when something changes." Sends once, when the field changes to the value. */
export function changeDraft({ collection, field, value, to, channel }: ChangeAnswers): Draft {
  const shown = valuesOfField(field).find((option) => option.value === value)?.label ?? value;
  const rest = collection.fields.filter((entry) => entry.name !== field.name && !(to.kind === "field" && entry.name === to.field));
  return through(channel, {
    ...blank(collection.slug, channel),
    name: `Email when ${fieldLabel(field).toLowerCase()} becomes ${shown.toLowerCase()}`,
    on: "update",
    condition: { mode: "becomes", field: field.name, value },
    to: to.kind === "field" ? `{{ doc.${to.field} }}` : to.address,
    subject: `${collection.label} update`,
    body: `<p>The ${escapeHtml(fieldLabel(field).toLowerCase())} is now <strong>${escapeHtml(shown)}</strong>.</p>${summaryHtmlOf(rest, 5)}`,
  });
}

export interface TeamAnswers {
  collection: CollectionInfo;
  channel: Destination;
  /** Who or which chat to send to. Only Telegram and WhatsApp need one, because Slack goes to its own channel. */
  to: string;
}

/** "Tell the team chat when something new is added." */
export function teamDraft({ collection, channel, to }: TeamAnswers): Draft {
  const lines = summaryOf(collection.fields);
  return through(channel, {
    ...blank(collection.slug, channel),
    name: `Tell the team about a new ${collection.label}`,
    to,
    subject: `New ${collection.label}`,
    body: `A new ${collection.label.toLowerCase()} was added.${lines ? `\n\n${lines}` : ""}`,
  });
}
