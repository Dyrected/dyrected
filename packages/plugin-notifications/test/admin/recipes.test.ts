import { describe, expect, it } from "vitest";
import { ruleProblems } from "../../src/shared/rules.js";
import type { CollectionInfo, Destination } from "../../src/admin/lib/data.js";
import { valuesOf } from "../../src/admin/tabs/rules/draft.js";
import { RECIPES, changeDraft, changeFieldsOf, channelsFor, emailFieldsOf, startingValue, submissionDraft, summaryOf, teamDraft, valuesOfField } from "../../src/admin/tabs/rules/recipes.js";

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
    const [submission, change, team] = RECIPES;
    expect(channelsFor(submission!, all)).toEqual([email]);
    expect(channelsFor(change!, all)).toEqual([email]);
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
    expect(draft).toMatchObject({ format: "html" });
    expect(draft.body).toContain("<p>A new booking was added.</p>");
    expect(draft.body).toContain("<p><strong>Client name:</strong> {{ doc.clientName }}</p>");
    expect(draft.body).toContain("<strong>Notes:</strong> {{ doc.notes }}");
  });

  it("leaves out fields that are files or structures", () => {
    expect(draft.body).not.toContain("photos");
    expect(summaryOf(booking.fields)).not.toContain("upload");
  });

  it("is a rule the server accepts", () => {
    expect(problems(draft)).toEqual([]);
  });
});

describe("email someone when something changes", () => {
  const status = booking.fields.find((field) => field.name === "status")!;
  const toField = changeDraft({ collection: booking, field: status, value: "paid", to: { kind: "field", field: "clientEmail" }, channel: email });

  it("sends once, when the field changes to the value, to the address on the record", () => {
    expect(stored(toField)).toMatchObject({ on: "update", to: "{{ doc.clientEmail }}", when: "doc.status == 'paid' && previous.status != 'paid'", subject: "Booking update", format: "html", name: "Email when status becomes paid" });
  });

  it("names the new value the way the admin shows it, and does not assume what it means", () => {
    expect(toField.body).toContain("The status is now <strong>Paid</strong>.");
    expect(toField.body).not.toMatch(/receipt|payment|order/i);
  });

  it("does not repeat the watched field or the address in the message", () => {
    expect(toField.body).not.toContain("{{ doc.status }}");
    expect(toField.body).not.toContain("{{ doc.clientEmail }}");
    expect(toField.body).toContain("{{ doc.clientName }}");
  });

  it("can go to one fixed address instead", () => {
    const fixed = changeDraft({ collection: booking, field: status, value: "pending", to: { kind: "address", address: "ops@example.com" }, channel: email });
    expect(stored(fixed)).toMatchObject({ to: "ops@example.com" });
    expect(problems(fixed)).toEqual([]);
  });

  it("is a rule the server accepts", () => {
    expect(problems(toField)).toEqual([]);
  });

  it("does not let a label add markup to the message", () => {
    const tricky = changeDraft({ collection: booking, field: { name: "status", type: "select", label: "<b>x</b>", options: [{ label: "<i>y</i>", value: "y" }] }, value: "y", to: { kind: "address", address: "a@b.co" }, channel: email });
    expect(tricky.body).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(tricky.body).not.toContain("<i>");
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

  it("offers choice fields to watch, status-like names first", () => {
    expect(changeFieldsOf([{ name: "stage", type: "select" }, { name: "status", type: "select" }, { name: "title", type: "text" }]).map((field) => field.name)).toEqual(["status", "stage"]);
    expect(changeFieldsOf([{ name: "done", type: "boolean" }]).map((field) => field.name)).toEqual(["done"]);
  });

  it("starts with the second choice, and offers yes and no for a yes/no field", () => {
    const status = booking.fields.find((field) => field.name === "status");
    expect(startingValue(status)).toBe("paid");
    expect(valuesOfField({ name: "done", type: "boolean" }).map((option) => option.value)).toEqual(["true", "false"]);
    expect(startingValue(undefined)).toBe("");
  });
});
