import { describe, expect, it } from "vitest";
import { ruleProblems } from "../rules.js";
import type { CollectionInfo, Destination } from "../ui/data.js";
import { valuesOf } from "../ui/draft.js";
import { RECIPES, channelsFor, emailFieldsOf, guessPaidValue, receiptDraft, statusFieldsOf, submissionDraft, summaryOf, teamDraft } from "../ui/recipes.js";

const booking: CollectionInfo = {
  slug: "bookings",
  label: "Booking",
  plural: "Bookings",
  fields: [
    { name: "clientName", type: "text", label: "Client name" },
    { name: "clientEmail", type: "email", label: "Client email" },
    { name: "notes", type: "textarea" },
    { name: "photos", type: "upload" },
    { name: "status", type: "select", label: "Status", options: [{ label: "Waiting", value: "pending" }, { label: "Paid", value: "paid" }] },
  ],
};
const email: Destination = { key: "email:Email", channel: "email", destination: "Email", label: "Email" };
const slack: Destination = { key: "slack:Slack", channel: "slack", destination: "Slack", label: "Slack" };
const telegram: Destination = { key: "telegram:Team bot", channel: "telegram", destination: "Team bot", label: "Team bot · Telegram" };
const webhook: Destination = { key: "webhook:Hook", channel: "webhook", destination: "Hook", label: "Hook · Webhook" };

/** What would be stored, checked by the same rules the server uses. */
const stored = (draft: Parameters<typeof valuesOf>[0]) => valuesOf(draft, booking.fields);
const problems = (draft: Parameters<typeof valuesOf>[0]) => ruleProblems({ ...stored(draft), when: stored(draft).when || undefined } as never, { collections: ["bookings"], channels: ["email", "slack", "telegram", "whatsapp", "webhook"] });

describe("which channels a recipe can use", () => {
  it("offers email recipes only an email channel, and the team recipe only chat channels", () => {
    const all = [email, slack, telegram, webhook];
    const [submission, receipt, team] = RECIPES;
    expect(channelsFor(submission!, all)).toEqual([email]);
    expect(channelsFor(receipt!, all)).toEqual([email]);
    expect(channelsFor(team!, all)).toEqual([slack, telegram]);
  });

  it("offers nothing when the channel is not connected, so the page can say who to ask", () => {
    expect(channelsFor(RECIPES[0]!, [slack])).toEqual([]);
  });
});

describe("email me about something new", () => {
  const draft = submissionDraft({ collection: booking, to: "ada@example.com", channel: email });

  it("sends when a booking is added, with a message that says what arrived", () => {
    expect(draft).toMatchObject({ collection: "bookings", on: "create", channel: "email", destination: "Email", to: "ada@example.com", subject: "New Booking", name: "Email me about a new Booking" });
    expect(draft.body).toContain("A new booking was added.");
    expect(draft.body).toContain("Client name: {{ doc.clientName }}");
    expect(draft.body).toContain("Notes: {{ doc.notes }}");
  });

  it("leaves out fields that are files or structures", () => {
    expect(draft.body).not.toContain("photos");
    expect(summaryOf(booking.fields)).not.toContain("upload");
  });

  it("is a rule the server accepts", () => {
    expect(problems(draft)).toEqual([]);
  });
});

describe("email the customer when they have paid", () => {
  const draft = receiptDraft({ collection: booking, emailField: "clientEmail", statusField: "status", paidValue: "paid", channel: email });

  it("sends once, when the status changes to paid, to the address on the booking", () => {
    expect(stored(draft)).toMatchObject({ on: "update", to: "{{ doc.clientEmail }}", when: "doc.status == 'paid' && previous.status != 'paid'", subject: "We have received your payment" });
  });

  it("does not repeat the status or the address in the receipt", () => {
    expect(draft.body).not.toContain("{{ doc.status }}");
    expect(draft.body).not.toContain("{{ doc.clientEmail }}");
    expect(draft.body).toContain("Client name: {{ doc.clientName }}");
  });

  it("is a rule the server accepts", () => {
    expect(problems(draft)).toEqual([]);
  });
});

describe("tell the team chat", () => {
  it("goes to the channel's own place on Slack, with nobody to address", () => {
    const draft = teamDraft({ collection: booking, channel: slack, to: "" });
    expect(stored(draft)).toMatchObject({ channel: "slack", destination: "Slack", to: "Slack" });
    expect(problems(draft)).toEqual([]);
  });

  it("asks Telegram for a chat, and keeps it", () => {
    const draft = teamDraft({ collection: booking, channel: telegram, to: "-100123" });
    expect(stored(draft)).toMatchObject({ channel: "telegram", destination: "Team bot", to: "-100123" });
    expect(problems(draft)).toEqual([]);
  });
});

describe("guessing the right fields", () => {
  it("finds the email field by its type, then by its name", () => {
    expect(emailFieldsOf(booking.fields).map((field) => field.name)).toEqual(["clientEmail"]);
    expect(emailFieldsOf([{ name: "contactEmail", type: "text" }, { name: "name", type: "text" }]).map((field) => field.name)).toEqual(["contactEmail"]);
  });

  it("puts the status field first and guesses which value means paid", () => {
    expect(statusFieldsOf([{ name: "stage", type: "select" }, { name: "status", type: "select" }]).map((field) => field.name)[0]).toBe("status");
    expect(guessPaidValue(booking.fields.find((field) => field.name === "status"))).toBe("paid");
    expect(guessPaidValue(undefined)).toBe("paid");
  });
});
