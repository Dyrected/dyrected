import { describe, expect, it } from "vitest";
import { defineConfig } from "@dyrected/core";
import { createDyrectedApp, createServerClient } from "@dyrected/core/server";
import type { ServerClient } from "@dyrected/core";
import { InMemoryAdapter } from "@dyrected/core/conformance";
import { notificationsPlugin, type NotificationRule } from "../../src/server/index.js";
import { MESSAGES } from "../../src/server/deliver.js";
import { renderTemplate, templatePaths, invalidPlaceholders } from "../../src/shared/template.js";
import { runRule, runRuleAll, ruleProblems } from "../../src/shared/rules.js";

const trusted = { overrideAccess: true };

/** The server client is keyed by slug, so give the test collection a shape. */
interface Orders {
  create(data: Record<string, unknown>, call?: object): Promise<{ id: string }>;
  update(id: string, data: Record<string, unknown>, call?: object): Promise<{ id: string }>;
  delete(id: string, call?: object): Promise<unknown>;
}

describe("templates", () => {
  const context = { doc: { name: "Ada", email: "ada@example.com", items: [{ title: "Hat" }], total: 12.5, tags: ["a", "b"] }, user: null };

  it("fills placeholders from the document", () => {
    expect(renderTemplate("Hi {{ doc.name }}, {{doc.items[0].title}} costs {{ doc.total }} ({{ doc.tags }})", context)).toBe("Hi Ada, Hat costs 12.5 (a, b)");
  });

  it("turns anything missing into empty text", () => {
    expect(renderTemplate("[{{ doc.nope.deeper }}] [{{ user.name }}] [{{ other }}]", context)).toBe("[] [] []");
  });

  it("cannot run code or reach prototypes", () => {
    expect(renderTemplate("{{ doc.name.constructor }}|{{ doc.__proto__ }}|{{ doc.name + 1 }}|{{ process.env.SECRET }}", context)).toBe("|||");
    expect(invalidPlaceholders("{{ doc.name + 1 }} {{ doc.name }}")).toEqual(["doc.name + 1"]);
    expect(templatePaths("{{ doc.name }} {{ doc.name }} {{ doc.email }}")).toEqual(["doc.name", "doc.email"]);
  });
});

const paid: NotificationRule = {
  name: "Order paid",
  collection: "orders",
  on: "update",
  when: "doc.status == 'paid' && previous.status != 'paid'",
  channel: "email",
  to: "{{ doc.email }}",
  subject: "Paid",
  body: "Hi {{ doc.name }}",
};

describe("runRule", () => {
  const base = { collection: "orders", event: "update" as const };

  it("fires only when the condition holds", () => {
    expect(runRule(paid, { ...base, doc: { status: "paid", email: "a@b.co", name: "Ada" }, previous: { status: "new" } })).toMatchObject({ status: "message", to: "a@b.co", body: "Hi Ada" });
    expect(runRule(paid, { ...base, doc: { status: "paid" }, previous: { status: "paid" } })).toEqual({ status: "skip" });
  });

  it("reports a rule that matched but made an unusable message", () => {
    const outcome = runRule(paid, { ...base, doc: { status: "paid", name: "Ada" }, previous: { status: "new" } });
    expect(outcome).toMatchObject({ status: "error", error: expect.stringContaining("recipient is empty") });
  });
});

describe("ruleProblems", () => {
  const known = { collections: ["orders"], channels: ["email" as const] };
  it("accepts a good rule", () => expect(ruleProblems(paid, known)).toEqual([]));
  it("explains each mistake", () => {
    const problems = ruleProblems({ ...paid, collection: "oders", channel: "slack", when: "doc.status ==", on: "created" as never }, known).join("\n");
    expect(problems).toContain('"oders" does not exist');
    expect(problems).toContain('"slack" is not set up');
    expect(problems).toContain("cannot be read");
    expect(problems).toContain('"on" must be');
  });
  it("refuses to watch the notifications collections", () => {
    expect(ruleProblems({ ...paid, collection: "notifications_messages" }, { ...known, collections: ["notifications_messages"] }).join()).toContain("cannot watch");
  });
});

async function app(rules: NotificationRule[]) {
  const config = defineConfig({
    db: new InMemoryAdapter(),
    collections: [{ slug: "orders", fields: [{ name: "name", type: "text" }, { name: "email", type: "text" }, { name: "status", type: "text" }] }],
    globals: [],
    plugins: [notificationsPlugin({ email: { from: "Shop <s@example.com>", apiKey: "k" }, notify: rules })],
  });
  await createDyrectedApp(config as never);
  return createServerClient(config as never, { allowOverrideAccess: true }) as unknown as ServerClient;
}

const sent = async (server: ServerClient) => (await server.collection(MESSAGES).find({ sort: "createdAt" }, trusted)).docs as Array<Record<string, unknown>>;

describe("rules in a running app", () => {
  it("queues a message when a document changes in the way the rule describes", async () => {
    const server = await app([paid]);
    const orders = server.collection("orders") as unknown as Orders;
    const order = await orders.create({ name: "Ada", email: "ada@example.com", status: "new" }, trusted);
    expect(await sent(server)).toHaveLength(0);

    await orders.update(order.id, { status: "paid" }, trusted);
    const [message] = await sent(server);
    expect(message).toMatchObject({ channel: "email", to: "ada@example.com", subject: "Paid", body: "Hi Ada", status: "pending", rule: "Order paid" });
    expect(message?.meta).toMatchObject({ rule: "Order paid", collection: "orders", event: "update", documentId: order.id });

    await orders.update(order.id, { name: "Ada L." }, trusted);
    expect(await sent(server)).toHaveLength(1);
  });

  it("reacts to create and delete", async () => {
    const server = await app([
      { name: "New order", collection: "orders", on: "create", channel: "email", to: "{{ doc.email }}", body: "Welcome {{ doc.name }}" },
      { name: "Gone", collection: "orders", on: "delete", channel: "email", to: "{{ doc.email }}", body: "Bye {{ doc.name }}" },
    ]);
    const orders = server.collection("orders") as unknown as Orders;
    const order = await orders.create({ name: "Ada", email: "ada@example.com" }, trusted);
    await orders.delete(order.id, { ...trusted, permanent: true } as never);
    expect((await sent(server)).map((message) => message.body)).toEqual(["Welcome Ada", "Bye Ada"]);
  });

  it("records a failed message when the rule cannot build one, and never breaks the save", async () => {
    const server = await app([paid]);
    const orders = server.collection("orders") as unknown as Orders;
    const order = await orders.create({ name: "Ada", status: "new" }, trusted);
    await expect(orders.update(order.id, { status: "paid" }, trusted)).resolves.toBeTruthy();
    const [message] = await sent(server);
    expect(message).toMatchObject({ status: "failed", rule: "Order paid" });
    expect(String(message?.lastError)).toContain('Rule "Order paid"');
  });

  it("refuses to start with a rule that cannot work", async () => {
    await expect(app([{ ...paid, collection: "oders" }])).rejects.toThrow(/"oders" does not exist/);
  });

  it("fans out to multiple deduplicated email recipients", async () => {
    const server = await app([
      { name: "Team alert", collection: "orders", on: "create", channel: "email", to: "a@example.com, B@example.com, a@example.com", subject: "New", body: "Order for {{ doc.name }}" },
    ]);
    const orders = server.collection("orders") as unknown as Orders;
    await orders.create({ name: "Ada", email: "ada@example.com" }, trusted);
    const queued = await sent(server);
    expect(queued.map((msg) => msg.to)).toEqual(["a@example.com", "B@example.com"]);
  });

  it("validates multiple recipients and returns one outcome per unique address", () => {
    const outcomes = runRuleAll(
      { name: "Alert", collection: "orders", on: "create", channel: "email", to: ["a@example.com", "b@example.com", "A@example.com"], body: "Hi {{ doc.name }}" },
      { collection: "orders", event: "create", doc: { name: "Ada" } },
    );
    expect(outcomes).toHaveLength(2);
    expect(outcomes[0]).toMatchObject({ status: "message", to: "a@example.com" });
    expect(outcomes[1]).toMatchObject({ status: "message", to: "b@example.com" });
  });

  it("renders a saved __email_templates HTML template and supports config.email.send fallback", async () => {
    const coreSend = async (mail: Record<string, unknown>) => {
      dispatched.push(mail);
    };
    const dispatched: Array<Record<string, unknown>> = [];
    const config = defineConfig({
      db: new InMemoryAdapter(),
      email: { from: "App <noreply@example.com>", adminEditable: true, send: coreSend as never },
      collections: [{ slug: "orders", fields: [{ name: "name", type: "text" }, { name: "email", type: "text" }, { name: "data", type: "json" }] }],
      globals: [],
      plugins: [
        notificationsPlugin({
          manageInAdmin: false,
          notify: [
            {
              name: "Submission alert",
              collection: "orders",
              on: "create",
              channel: "email",
              to: "team@example.com",
              format: "template",
              template: "submission_alert",
            },
          ],
        }),
      ],
    });
    await createDyrectedApp(config as never);
    const server = createServerClient(config as never, { allowOverrideAccess: true }) as unknown as ServerClient;
    await (server.collection("__email_templates") as unknown as Orders).create(
      {
        collectionSlug: "*",
        purpose: "submission_alert",
        format: "html",
        subject: "New from {{ doc.name }}",
        rawHtml: '<table role="presentation" style="width:100%"><tr><td>{{ doc.data | table }}</td></tr></table>',
        active: true,
      },
      trusted,
    );
    await (server.collection("orders") as unknown as Orders).create(
      { name: "Ada", email: "ada@example.com", data: { company: "Analytical Engines", note: "<script>x</script>" } },
      trusted,
    );
    const task = (config.tasks ?? []).find((t: { name: string }) => t.name === "notifications:deliver") as { run(ctx: { signal: AbortSignal }): Promise<void> };
    await task.run({ signal: new AbortController().signal });
    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]).toMatchObject({ type: "html", to: "team@example.com", from: "App <noreply@example.com>", subject: "New from Ada" });
    expect(String(dispatched[0]?.html)).toContain("Analytical Engines");
    expect(String(dispatched[0]?.html)).toContain("&lt;script&gt;x&lt;/script&gt;");
    expect(String(dispatched[0]?.html)).not.toContain("<script>");
  });

  it("dispatches external_template entries with type: 'template' to config.email.send", async () => {
    const dispatched: Array<Record<string, unknown>> = [];
    const config = defineConfig({
      db: new InMemoryAdapter(),
      email: { from: "App <noreply@example.com>", adminEditable: true, send: async (mail: Record<string, unknown>) => { dispatched.push(mail); } },
      collections: [{ slug: "orders", fields: [{ name: "name", type: "text" }, { name: "email", type: "text" }] }],
      globals: [],
      plugins: [
        notificationsPlugin({
          manageInAdmin: false,
          notify: [
            { name: "Welcome", collection: "orders", on: "create", channel: "email", to: "{{ doc.email }}", format: "template", template: "order_welcome" },
          ],
        }),
      ],
    });
    await createDyrectedApp(config as never);
    const server = createServerClient(config as never, { allowOverrideAccess: true }) as unknown as ServerClient;
    await (server.collection("__email_templates") as unknown as Orders).create(
      { collectionSlug: "*", purpose: "order_welcome", format: "external_template", externalTemplateId: "42", subject: "Welcome {{ doc.name }}", active: true },
      trusted,
    );
    await (server.collection("orders") as unknown as Orders).create({ name: "Ada", email: "ada@example.com" }, trusted);
    const task = (config.tasks ?? []).find((t: { name: string }) => t.name === "notifications:deliver") as { run(ctx: { signal: AbortSignal }): Promise<void> };
    await task.run({ signal: new AbortController().signal });
    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]).toMatchObject({ type: "template", to: "ada@example.com", from: "App <noreply@example.com>", template: 42, subject: "Welcome Ada" });
  });

  it("deduplicates egress hosts in plugin permissions", () => {
    const plugin = notificationsPlugin({ email: { from: "Acme <a@example.com>", provider: "resend", apiKey: "k" } });
    const egress = plugin.permissions?.egress ?? [];
    expect(egress.length).toBe(new Set(egress).size);
  });
});
