import type { Channel } from "../types.js";
import type { FieldInfo } from "./condition.js";
import type { CollectionInfo, Destination } from "./data.js";
import { blank, type Draft } from "./draft.js";

/**
 * The few things most people want from notifications, written as the sentence they would say. Each one turns a
 * couple of answers into an ordinary rule, so a rule made here can be opened and changed like any other.
 */
export type RecipeId = "submission" | "receipt" | "team";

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
  { id: "receipt", title: "Email the customer when they have paid", blurb: "An order is marked paid, and the customer gets a receipt.", needs: "email" },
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

/** A few "Label: {{ doc.field }}" lines, so a message says what arrived and not only that something did. */
export function summaryOf(fields: FieldInfo[], limit = 6): string {
  return messageFields(fields)
    .slice(0, limit)
    .map((field) => `${fieldLabel(field)}: {{ doc.${field.name} }}`)
    .join("\n");
}

/** Fields that probably hold an email address, best guess first. */
export function emailFieldsOf(fields: FieldInfo[]): FieldInfo[] {
  const typed = fields.filter((field) => field.type === "email");
  if (typed.length > 0) return typed;
  return fields.filter((field) => /e-?mail/i.test(field.name) && !NOT_TEXT.has(field.type ?? "text"));
}

/** Fields that probably say where an order or booking stands, best guess first. */
export function statusFieldsOf(fields: FieldInfo[]): FieldInfo[] {
  const choices = fields.filter((field) => field.type === "select" || field.type === "radio" || /status|state|paid/i.test(field.name));
  return [...choices].sort((a, b) => Number(/status|paid/i.test(b.name)) - Number(/status|paid/i.test(a.name)));
}

/** The choice in a status field that most likely means paid, to start the question with a sensible answer. */
export function guessPaidValue(field: FieldInfo | undefined): string {
  const options = field?.options ?? [];
  return options.find((option) => /paid|complete|success/i.test(`${option.value} ${option.label}`))?.value ?? "paid";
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
  const lines = summaryOf(collection.fields);
  return through(channel, {
    ...blank(collection.slug, channel),
    name: `Email me about a new ${collection.label}`,
    to,
    subject: `New ${collection.label}`,
    body: `A new ${collection.label.toLowerCase()} was added.${lines ? `\n\n${lines}` : ""}`,
  });
}

export interface ReceiptAnswers {
  collection: CollectionInfo;
  /** The field that holds the customer's email address. */
  emailField: string;
  /** The field that says where the order stands, and the value that means it is paid. */
  statusField: string;
  paidValue: string;
  channel: Destination | undefined;
}

/** "Email the customer when they have paid." Sends once, when the status changes to paid. */
export function receiptDraft({ collection, emailField, statusField, paidValue, channel }: ReceiptAnswers): Draft {
  const lines = summaryOf(collection.fields.filter((field) => field.name !== statusField && field.name !== emailField), 5);
  return through(channel, {
    ...blank(collection.slug, channel),
    name: `Email the customer when a ${collection.label.toLowerCase()} is paid`,
    on: "update",
    condition: { mode: "becomes", field: statusField, value: paidValue },
    to: `{{ doc.${emailField} }}`,
    subject: "We have received your payment",
    body: `Thank you! We have received your payment.${lines ? `\n\n${lines}` : ""}`,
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
