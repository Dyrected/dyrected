import { afterEach, describe, expect, it, vi } from "vitest";
import { defineConfig, secretRef } from "@dyrected/core";
import { createDyrectedApp, createServerClient } from "@dyrected/core/server";
import type { ServerClient } from "@dyrected/core";
import { InMemoryAdapter } from "@dyrected/core/conformance";
import { notificationsPlugin, type NotificationsOptions } from "../index.js";
import { decryptSecret, encryptSecret, isEncrypted } from "../crypto.js";
import { cachedLoader, CHANNELS, RULES, SECRET_MASK } from "../store.js";
import { MESSAGES, deliverPending } from "../deliver.js";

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
    const saved = await channels.create({ channel: "slack", secret: "https://hooks.slack.com/services/T/B/x" }, trusted);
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
    await expect(table(CHANNELS).create({ channel: "slack", secret: "https://hooks.slack.com/services/T/B/x" }, trusted)).rejects.toThrow(/encryptionKey/);
  });

  it("checks what each channel needs", async () => {
    const { table } = await app();
    await expect(table(CHANNELS).create({ channel: "email", from: "a@b.co" }, trusted)).rejects.toThrow(/Resend API key/);
    await expect(table(CHANNELS).create({ channel: "webhook", url: "http://example.com" }, trusted)).rejects.toThrow(/https/);
    await expect(table(CHANNELS).create({ channel: "whatsapp", enabled: false }, trusted)).resolves.toBeTruthy();
  });

  it("is used to send, and decrypted only then", async () => {
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { table, deliver } = await app();
    await table(CHANNELS).create({ channel: "telegram", secret: "123456:ABC" }, trusted);
    await table(MESSAGES).create({ channel: "telegram", to: "@mychannel", body: "Hello", status: "pending", attempts: 0 }, trusted);

    await deliver();
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toBe("https://api.telegram.org/bot123456%3AABC/sendMessage");
    expect((await table(MESSAGES).find({}, trusted)).docs[0]).toMatchObject({ status: "sent" });
  });

  it("fails with a clear reason when the channel is not set up anywhere", async () => {
    const { table, deliver } = await app();
    await table(MESSAGES).create({ channel: "slack", to: "#alerts", body: "Hello", status: "pending", attempts: 0 }, trusted);
    await deliver();
    expect((await table(MESSAGES).find({}, trusted)).docs[0]?.lastError).toMatch(/slack channel is not set up/);
  });

  it("prefers a channel set in code over one saved in the admin", async () => {
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { table, deliver } = await app({ slack: { webhookUrl: "https://hooks.slack.com/services/CODE" } });
    await table(CHANNELS).create({ channel: "slack", secret: "https://hooks.slack.com/services/ADMIN" }, trusted);
    await table(MESSAGES).create({ channel: "slack", to: "#a", body: "Hi", status: "pending", attempts: 0 }, trusted);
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
