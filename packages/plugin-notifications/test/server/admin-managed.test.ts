import { afterEach, describe, expect, it, vi } from "vitest";
import { defineConfig, secretRef } from "@dyrected/core";
import { createDyrectedApp, createServerClient } from "@dyrected/core/server";
import type { ServerClient } from "@dyrected/core";
import { InMemoryAdapter } from "@dyrected/core/conformance";
import { notificationsPlugin, type NotificationsOptions } from "../../src/server/index.js";
import { decryptSecret, encryptSecret, isEncrypted } from "../../src/server/crypto.js";
import { cachedLoader, CHANNELS, RULES, SECRET_MASK } from "../../src/server/store.js";
import { MESSAGES, deliverPending } from "../../src/server/deliver.js";

const KEY = "k".repeat(40);
const trusted = { overrideAccess: true };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("secret encryption", () => {
  it("round-trips, differs each time, and does not contain the secret", async () => {
    const one = await encryptSecret("re_live_key", KEY);
    const two = await encryptSecret("re_live_key", KEY);
    expect(isEncrypted(one)).toBe(true);
    expect(one).not.toContain("re_live_key");
    expect(one).not.toBe(two);
    expect(await decryptSecret(one, KEY)).toBe("re_live_key");
  });

  it("says what to do when the key changed or the value was altered", async () => {
    const stored = await encryptSecret("x", KEY);
    await expect(decryptSecret(stored, "z".repeat(40))).rejects.toThrow(/enter the secret again/);
    await expect(decryptSecret(stored.slice(0, -4) + "AAAA", KEY)).rejects.toThrow(/could not be decrypted/);
  });
});

describe("cachedLoader", () => {
  it("reuses a value until it expires or is cleared", async () => {
    let clock = 0;
    let now = 0;
    const load = vi.fn(async () => ++clock);
    const cache = cachedLoader(load, 1000, () => now);
    expect(await cache.get()).toBe(1);
    now = 999;
    expect(await cache.get()).toBe(1);
    now = 1000;
    expect(await cache.get()).toBe(2);
    cache.clear();
    expect(await cache.get()).toBe(3);
  });
});

interface Table {
  find(args?: object, call?: object): Promise<{ docs: Array<Record<string, any>> }>;
  create(data: Record<string, unknown>, call?: object): Promise<Record<string, any>>;
  update(id: string, data: Record<string, unknown>, call?: object): Promise<Record<string, any>>;
}

async function app(options: NotificationsOptions = {}) {
  const config = defineConfig({
    db: new InMemoryAdapter(),
    collections: [{ slug: "orders", fields: [{ name: "email", type: "text" }, { name: "status", type: "text" }] }],
    globals: [],
    plugins: [notificationsPlugin({ encryptionKey: KEY, ...options })],
  });
  await createDyrectedApp(config as never);
  const server = createServerClient(config as never, { allowOverrideAccess: true }) as unknown as ServerClient;
  /** Runs the plugin's own delivery task, the way the scheduler does. */
  const deliver = async () => {
    const task = (config.tasks ?? []).find((candidate: { name: string }) => candidate.name === "notifications:deliver");
    await (task as unknown as { run(context: { signal: AbortSignal }): Promise<void> }).run({ signal: new AbortController().signal });
  };
  return { config, server, deliver, table: (slug: string) => server.collection(slug) as unknown as Table };
}

describe("channels set up in the admin", () => {
  it("encrypts the secret on save and keeps it when the browser sends the mask back", async () => {
    const { table } = await app();
    const channels = table(CHANNELS);
    const saved = await channels.create({ name: "Slack", channel: "slack", secret: "https://hooks.slack.com/services/T/B/x" }, trusted);
    const [stored] = (await channels.find({}, trusted)).docs;
    expect(stored).toMatchObject({ channel: "slack", enabled: true });
    expect(isEncrypted(stored?.secret)).toBe(true);
    expect(JSON.stringify(stored)).not.toContain("hooks.slack.com/services/T/B/x");

    await channels.update(saved.id, { enabled: true, secret: SECRET_MASK }, trusted);
    const [again] = (await channels.find({}, trusted)).docs;
    expect(again?.secret).toBe(stored?.secret);
    expect(again?.channel).toBe("slack");

    await channels.update(saved.id, { secret: "https://hooks.slack.com/services/T/B/new" }, trusted);
    const [changed] = (await channels.find({}, trusted)).docs;
    expect(changed?.secret).not.toBe(stored?.secret);
  });

  it("never gives the secret to a request from outside, only the mask", async () => {
    const { config } = await app();
    const channels = (config.collections as unknown as Array<{ slug: string; hooks?: Record<string, unknown[]> }>).find((collection) => collection.slug === CHANNELS)!;
    const [redact] = channels.hooks!.afterRead as Array<(args: { doc: Record<string, unknown>; req: { source?: string } }) => Record<string, unknown>>;
    const stored = { id: "1", channel: "telegram", secret: await encryptSecret("123456:ABC", KEY) };

    expect(redact!({ doc: stored, req: {} })).toEqual({ ...stored, secret: SECRET_MASK });
    expect(JSON.stringify(redact!({ doc: stored, req: {} }))).not.toContain("enc:v1");
    expect(redact!({ doc: stored, req: { source: "local" } })).toBe(stored);
    expect(redact!({ doc: { id: "2", channel: "webhook" }, req: {} })).not.toHaveProperty("secret", SECRET_MASK);
  });

  it("refuses to store a secret without an encryption key, and says how to fix it", async () => {
    const { table } = await app({ encryptionKey: undefined });
    await expect(table(CHANNELS).create({ name: "Slack", channel: "slack", secret: "https://hooks.slack.com/services/T/B/x" }, trusted)).rejects.toThrow(/encryptionKey/);
  });

  it("checks what each channel needs", async () => {
    const { table } = await app();
    await expect(table(CHANNELS).create({ name: "Email", channel: "email", from: "a@b.co" }, trusted)).rejects.toThrow(/Resend API key/);
    await expect(table(CHANNELS).create({ name: "Webhook", channel: "webhook", url: "http://example.com" }, trusted)).rejects.toThrow(/https/);
    await expect(table(CHANNELS).create({ name: "Whatsapp", channel: "whatsapp", enabled: false }, trusted)).resolves.toBeTruthy();
  });

  it("is used to send, and decrypted only then", async () => {
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { table, deliver } = await app();
    await table(CHANNELS).create({ name: "Telegram", channel: "telegram", secret: "123456:ABC" }, trusted);
    await table(MESSAGES).create({ name: "Telegram", channel: "telegram", to: "@mychannel", body: "Hello", status: "pending", attempts: 0 }, trusted);

    await deliver();
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toBe("https://api.telegram.org/bot123456%3AABC/sendMessage");
    expect((await table(MESSAGES).find({}, trusted)).docs[0]).toMatchObject({ status: "sent" });
  });

  it("fails with a clear reason when the channel is not set up anywhere", async () => {
    const { table, deliver } = await app();
    await table(MESSAGES).create({ name: "Slack", channel: "slack", to: "#alerts", body: "Hello", status: "pending", attempts: 0 }, trusted);
    await deliver();
    expect((await table(MESSAGES).find({}, trusted)).docs[0]?.lastError).toMatch(/slack channel is not set up/);
  });

  it("prefers a channel set in code over one saved in the admin", async () => {
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { table, deliver } = await app({ slack: { webhookUrl: "https://hooks.slack.com/services/CODE" } });
    await table(CHANNELS).create({ name: "Admin slack", channel: "slack", secret: "https://hooks.slack.com/services/ADMIN" }, trusted);
    await table(MESSAGES).create({ name: "Slack", channel: "slack", to: "#a", body: "Hi", status: "pending", attempts: 0 }, trusted);
    await deliver();
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe("https://hooks.slack.com/services/CODE");
  });
});

describe("rules written in the admin", () => {
  it("fire like rules in code, and take effect right after they are saved", async () => {
    const { table } = await app({ webhook: { url: "https://hooks.example.com/in" } });
    const orders = table("orders");
    await orders.create({ email: "before@example.com", status: "new" }, trusted);
    expect((await table(MESSAGES).find({}, trusted)).docs).toHaveLength(0);

    await table(RULES).create(
      { name: "New order", collection: "orders", on: "create", channel: "webhook", to: "orders", body: "Order from {{ doc.email }}" },
      trusted,
    );
    await orders.create({ email: "ada@example.com", status: "new" }, trusted);
    const messages = (await table(MESSAGES).find({}, trusted)).docs;
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ body: "Order from ada@example.com", rule: "New order", channel: "webhook" });
  });

  it("ignores a disabled rule", async () => {
    const { table } = await app();
    await table(RULES).create({ name: "Off", enabled: false, collection: "orders", on: "create", channel: "slack", to: "#x", body: "hi" }, trusted);
    await table("orders").create({ email: "a@b.co" }, trusted);
    expect((await table(MESSAGES).find({}, trusted)).docs).toHaveLength(0);
  });

  it("is refused with a plain reason when it cannot work", async () => {
    const { table } = await app();
    await expect(
      table(RULES).create({ name: "Bad", collection: "orders", on: "update", when: "doc.status ==", channel: "slack", to: "#x", body: "hi" }, trusted),
    ).rejects.toThrow(/cannot be read/);
  });

  it("is not offered when the admin is turned off", async () => {
    const { server } = await app({ manageInAdmin: false, webhook: { url: "https://hooks.example.com/in" } });
    await expect((server.collection(RULES) as unknown as Table).find({}, trusted)).rejects.toThrow();
  });

  it("can use secretRef for the encryption key", () => {
    expect(() => notificationsPlugin({ encryptionKey: secretRef("NOTIFICATIONS_KEY") })).not.toThrow();
  });
});

describe("more than one channel of a type", () => {
  const hooks = (fetchMock: { mock: { calls: unknown[][] } }) => fetchMock.mock.calls.map((call) => String((call as unknown as [string])[0]));
  const queue = (table: (slug: string) => Table, destination?: string) =>
    table(MESSAGES).create({ channel: "webhook", ...(destination ? { destination } : {}), to: "x", body: "Hi", status: "pending", attempts: 0 }, trusted);

  it("sends through the webhook a message names, among several set in code", async () => {
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { table, deliver } = await app({
      webhook: [
        { name: "Orders webhook", url: "https://orders.example.com/in" },
        { name: "Support webhook", url: "https://support.example.com/in" },
      ],
    });
    await queue(table, "Support webhook");
    await queue(table);
    await deliver();
    expect(hooks(fetchMock)).toEqual(["https://support.example.com/in", "https://orders.example.com/in"]);
  });

  it("sends through the saved webhook a message names, even when one is set in code", async () => {
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { table, deliver } = await app({ webhook: { url: "https://code.example.com/in" } });
    await table(CHANNELS).create({ name: "Billing webhook", channel: "webhook", url: "https://billing.example.com/in" }, trusted);
    await table(CHANNELS).create({ name: "Support webhook", channel: "webhook", url: "https://support.example.com/in" }, trusted);
    await queue(table, "Support webhook");
    await deliver();
    expect(hooks(fetchMock)).toEqual(["https://support.example.com/in"]);
  });

  it("uses the oldest enabled saved channel when a message names none, and says so when the named one is gone", async () => {
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { table, deliver } = await app();
    await table(CHANNELS).create({ name: "Old", channel: "webhook", url: "https://old.example.com/in", enabled: false }, trusted);
    await table(CHANNELS).create({ name: "First", channel: "webhook", url: "https://first.example.com/in" }, trusted);
    await queue(table);
    await queue(table, "Missing");
    await deliver();
    expect(hooks(fetchMock)).toEqual(["https://first.example.com/in"]);
    const failed = (await table(MESSAGES).find({}, trusted)).docs.find((doc) => doc.destination === "Missing");
    expect(failed?.lastError).toMatch(/no webhook channel called "Missing"/);
  });

  it("keeps names unique, fixed, and apart from the ones in code", async () => {
    const { table } = await app({ webhook: { name: "Orders webhook", url: "https://orders.example.com/in" } });
    const saved = await table(CHANNELS).create({ name: "Support webhook", channel: "webhook", url: "https://s.example.com/in" }, trusted);
    await expect(table(CHANNELS).create({ name: "Support webhook", channel: "webhook", url: "https://t.example.com/in" }, trusted)).rejects.toThrow();
    await expect(table(CHANNELS).create({ name: "Orders webhook", channel: "webhook", url: "https://t.example.com/in" }, trusted)).rejects.toThrow(/dyrected\.config\.ts/);
    await expect(table(CHANNELS).update(saved.id, { name: "Renamed" }, trusted)).rejects.toThrow(/cannot change/);
  });

  it("checks that the channel a rule names exists and is of the right type", async () => {
    const { table } = await app({ webhook: { name: "Orders webhook", url: "https://orders.example.com/in" } });
    const rule = { name: "Ping", collection: "orders", on: "create", channel: "webhook", to: "x", body: "Hi" };
    await expect(table(RULES).create({ ...rule, destination: "Nope" }, trusted)).rejects.toThrow(/no webhook channel called "Nope"/);
    await expect(table(RULES).create({ ...rule, channel: "slack", destination: "Orders webhook" }, trusted)).rejects.toThrow(/is a webhook channel/);
    await expect(table(RULES).create({ ...rule, destination: "Orders webhook" }, trusted)).resolves.toBeTruthy();
  });

  it("asks every entry to be named when a type is set more than once, with no repeats", async () => {
    await expect(app({ webhook: [{ url: "https://a.example.com" }, { name: "B", url: "https://b.example.com" }] })).rejects.toThrow(/needs a `name`/);
    await expect(app({ webhook: [{ name: "A", url: "https://a.example.com" }, { name: "A", url: "https://b.example.com" }] })).rejects.toThrow(/Two channels are called "A"/);
  });

  it("refuses a code rule that names a channel which cannot exist", async () => {
    const rule = { name: "Ping", collection: "orders", on: "create" as const, channel: "webhook" as const, destination: "Nope", to: "x", body: "Hi" };
    await expect(app({ manageInAdmin: false, webhook: { name: "Orders webhook", url: "https://a.example.com" }, notify: [rule] })).rejects.toThrow(/no webhook channel called "Nope"/);
  });
});

describe("what the Notifications page is told", () => {
  const capabilities = async (options: NotificationsOptions) => {
    const { config } = await app(options);
    const channels = (config.collections as unknown as Array<{ slug: string; fields: Array<{ name: string; defaultValue?: any }> }>).find((collection) => collection.slug === CHANNELS)!;
    return channels.fields.find((field) => field.name === "capabilities")!.defaultValue;
  };

  it("lists channels set in code by name, with nothing secret, and whether to show the developer guide", async () => {
    const found = await capabilities({ webhook: [{ name: "Orders", url: "https://orders.example.com/secret-path?token=abc" }, { name: "Support", url: "https://support.example.com/in" }], developerGuide: false });
    expect(found.codeChannels).toEqual([
      { channel: "webhook", name: "Orders", detail: "Posts to orders.example.com" },
      { channel: "webhook", name: "Support", detail: "Posts to support.example.com" },
    ]);
    expect(JSON.stringify(found)).not.toContain("token=abc");
    expect(found.guide).toBe(false);
    expect((await capabilities({})).guide).toBe(true);
  });
});

describe("who can connect channels", () => {
  /** What a signed-in person may do with a collection, from the access rules the plugin set. */
  async function accessOf(options: NotificationsOptions, slug: string) {
    const { config } = await app(options);
    return (config.collections as unknown as Array<{ slug: string; access: Record<string, unknown> }>).find((collection) => collection.slug === slug)!.access;
  }

  it("lets rule writers read channels but only developers change them, when channelsAccess is narrower", async () => {
    const access = await accessOf({ manageAccess: "user != null", channelsAccess: "'developer' in user.roles" }, CHANNELS);
    expect(access).toMatchObject({ read: "user != null", create: "'developer' in user.roles", update: "'developer' in user.roles", delete: "'developer' in user.roles" });
  });

  it("falls back to manageAccess, so nothing changes until a developer narrows it", async () => {
    const access = await accessOf({ manageAccess: "'admin' in user.roles" }, CHANNELS);
    expect(access).toMatchObject({ read: "'admin' in user.roles", create: "'admin' in user.roles" });
  });

  it("does not narrow who writes rules", async () => {
    const access = await accessOf({ manageAccess: "user != null", channelsAccess: "'developer' in user.roles" }, "notifications_rules");
    expect(access).toMatchObject({ create: "user != null", update: "user != null", delete: "user != null" });
  });
});
