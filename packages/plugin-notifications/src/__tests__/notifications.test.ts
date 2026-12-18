import { afterEach, describe, expect, it, vi } from "vitest";
import { defineConfig, secretRef } from "@dyrected/core";
import { createDyrectedApp, createServerClient } from "@dyrected/core/server";
import type { ServerClient } from "@dyrected/core";
import { testPlugin, testPluginAdmin } from "@dyrected/core/testing";
import { InMemoryAdapter } from "@dyrected/core/conformance";
import { notificationsPlugin } from "../index.js";
import { backoffMs, deliverPending, enqueueNotification, MESSAGES } from "../deliver.js";
import { sendEmail, sendSlack, sendTelegram, sendWebhook, sendWhatsApp } from "../channels.js";
import type { WebhookChannel } from "../types.js";

const options = {
  email: { from: "Shop <shop@example.com>", apiKey: "re_key" },
  webhook: { url: "https://hooks.example.com/in", secret: "shh" },
  slack: { webhookUrl: "https://hooks.slack.com/services/T000/B000/secret-part" },
  telegram: { botToken: "123456:ABC-def_GHI" },
};
const message = { id: "1", channel: "email" as const, to: "ada@example.com", subject: "Hi", body: "Hello Ada" };

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(status = 200, text = "ok") {
  const fetchMock = vi.fn(async () => new Response(text, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("channels", () => {
  it("sends email through Resend with the api key", async () => {
    const fetchMock = stubFetch();
    await sendEmail(message, options.email, "re_key");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_key");
    expect(JSON.parse(init.body as string)).toMatchObject({ to: ["ada@example.com"], subject: "Hi", text: "Hello Ada" });
  });

  it("sends WhatsApp text through the Graph API", async () => {
    const fetchMock = stubFetch();
    await sendWhatsApp({ ...message, channel: "whatsapp", to: "2348012345678" }, { phoneNumberId: "123", token: "t" }, "tok");
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toContain("/123/messages");
  });

  it("signs webhook bodies so the receiver can verify them", async () => {
    const fetchMock = stubFetch();
    await sendWebhook({ ...message, channel: "webhook", to: "x" }, options.webhook as WebhookChannel, "shh");
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>)["X-Dyrected-Signature"]).toMatch(/^[a-f0-9]{64}$|^sha256=/);
  });

  it("posts to the Slack webhook with the subject in bold, and never puts the URL in an error", async () => {
    const fetchMock = stubFetch();
    await sendSlack(message, options.slack.webhookUrl);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(options.slack.webhookUrl);
    expect(JSON.parse(init.body as string)).toEqual({ text: "*Hi*\nHello Ada" });

    stubFetch(404, "no_service");
    const error = await sendSlack(message, options.slack.webhookUrl).catch((caught: Error) => caught);
    expect((error as Error).message).toBe("Slack answered 404: no_service");
    expect((error as Error).message).not.toContain("secret-part");
  });

  it("sends Telegram messages through the bot API to the chat", async () => {
    const fetchMock = stubFetch();
    await sendTelegram({ ...message, channel: "telegram", to: " @mychannel " }, options.telegram.botToken);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.telegram.org/bot123456%3AABC-def_GHI/sendMessage");
    expect(JSON.parse(init.body as string)).toEqual({ chat_id: "@mychannel", text: "Hi\nHello Ada" });

    stubFetch(400, '{"ok":false,"description":"Bad Request: chat not found"}');
    await expect(sendTelegram({ ...message, channel: "telegram", to: "1" }, "t")).rejects.toThrow("Telegram answered 400: {\"ok\":false,\"description\":\"Bad Request: chat not found\"}");
  });

  it("stores a short reason when a provider refuses", async () => {
    stubFetch(401, "bad key");
    await expect(sendEmail(message, options.email, "x")).rejects.toThrow("Resend answered 401: bad key");
  });
});

describe("backoff", () => {
  it("doubles from a minute and stops at an hour", () => {
    expect([1, 2, 3].map(backoffMs)).toEqual([60_000, 120_000, 240_000]);
    expect(backoffMs(20)).toBe(3_600_000);
  });
});

async function outbox() {
  const config = defineConfig({
    db: new InMemoryAdapter(),
    collections: [{ slug: "pages", fields: [{ name: "title", type: "text" }] }],
    globals: [],
    plugins: [notificationsPlugin(options)],
  });
  await createDyrectedApp(config as never);
  return createServerClient(config as never, { allowOverrideAccess: true }) as unknown as ServerClient;
}

describe("delivery", () => {
  const trusted = { overrideAccess: true };

  it("keeps an HTML message as HTML from the rule's message to the sender", async () => {
    const server = await outbox();
    await enqueueNotification(server, { channel: "email", to: "ada@example.com", subject: "Hi", body: "<p>Hello <strong>Ada</strong></p>", format: "html" }, trusted);
    const send = vi.fn(async () => {});
    await deliverPending(server, { maxAttempts: 3, send });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ body: "<p>Hello <strong>Ada</strong></p>", format: "html" }));
    const [stored] = (await server.collection(MESSAGES).find({}, trusted)).docs;
    expect(stored).toMatchObject({ format: "html" });
  });

  it("sends pending messages and records the result", async () => {
    const server = await outbox();
    await enqueueNotification(server, { channel: "email", to: "ada@example.com", subject: "Hi", body: "Hello" }, trusted);
    const send = vi.fn(async () => {});
    const result = await deliverPending(server, { maxAttempts: 3, send });
    expect(result).toEqual({ sent: 1, retrying: 0, failed: 0 });
    const [stored] = (await server.collection(MESSAGES).find({}, trusted)).docs;
    expect(stored).toMatchObject({ status: "sent", attempts: 1 });
  });

  it("retries later after a failure, then gives up at maxAttempts", async () => {
    const server = await outbox();
    await enqueueNotification(server, { channel: "email", to: "ada@example.com", body: "Hello" }, trusted);
    const send = vi.fn(async () => {
      throw new Error("down");
    });
    const start = new Date("2026-01-01T00:00:00Z");

    expect(await deliverPending(server, { maxAttempts: 2, send, now: start })).toEqual({ sent: 0, retrying: 1, failed: 0 });
    // Not due yet: nothing is attempted.
    expect(await deliverPending(server, { maxAttempts: 2, send, now: new Date(start.getTime() + 1000) })).toEqual({ sent: 0, retrying: 0, failed: 0 });
    expect(send).toHaveBeenCalledTimes(1);

    expect(await deliverPending(server, { maxAttempts: 2, send, now: new Date(start.getTime() + 120_000) })).toEqual({ sent: 0, retrying: 0, failed: 1 });
    const [stored] = (await server.collection(MESSAGES).find({}, trusted)).docs;
    expect(stored).toMatchObject({ status: "failed", lastError: "down", attempts: 2 });
  });

  it("checks Telegram and Slack recipients and Telegram length when the message is saved", async () => {
    const server = await outbox();
    for (const to of ["123456789", "-1001234567890", "@mychannel"]) {
      await expect(enqueueNotification(server, { channel: "telegram", to, body: "hi" }, trusted)).resolves.toMatchObject({ to });
    }
    for (const to of ["", "mychannel", "@ab", "12 34"]) {
      await expect(enqueueNotification(server, { channel: "telegram", to, body: "hi" }, trusted)).rejects.toThrow(/Telegram chat ID/);
    }
    await expect(enqueueNotification(server, { channel: "telegram", to: "1", body: "x".repeat(4097) }, trusted)).rejects.toThrow(/at most 4096/);
    await expect(enqueueNotification(server, { channel: "slack", to: "#alerts", body: "hi" }, trusted)).resolves.toMatchObject({ channel: "slack" });
    await expect(enqueueNotification(server, { channel: "slack", to: " ", body: "hi" }, trusted)).rejects.toThrow(/label for the Slack channel/);
  });

  it("rejects a recipient that does not suit the channel", async () => {
    const server = await outbox();
    await expect(enqueueNotification(server, { channel: "email", to: "not-an-email", body: "x" }, trusted)).rejects.toThrow();
  });
});

describe("plugin contract", () => {
  it("passes testPlugin and keeps the config entry free of UI code", () => {
    const { config, diagnostics } = testPlugin(() => notificationsPlugin(options));
    expect(config.collections.map((c) => c.slug)).toContain("notifications_messages");
    expect(config.tasks?.map((t) => t.name)).toContain("notifications:deliver");
    expect(diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  });

  it("declares the hosts and secrets of the channels it uses", () => {
    const { config } = testPlugin(() =>
      notificationsPlugin({ manageInAdmin: false, slack: { webhookUrl: secretRef("SLACK_URL") }, telegram: { botToken: secretRef("TELEGRAM_TOKEN") } }),
    );
    expect(config.pluginState!.plugins[0]!.permissions).toMatchObject({
      egress: ["hooks.slack.com", "api.telegram.org"],
      secrets: ["SLACK_URL", "TELEGRAM_TOKEN"],
    });
  });

  it("registers every component its config refers to", async () => {
    const { registered, unused } = await testPluginAdmin(() => notificationsPlugin(options), { admin: () => import("../admin.js") });
    expect(registered.map((r) => r.key).sort()).toEqual(["notifications.center"]);
    expect(unused).toEqual([]);
  });

  it("keeps the admin UI out of the config entry, so server bundlers never reach it", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(new URL("../index.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/from\s+["']\.\/admin|import\(\s*["']\.\/admin/);
  });

  it("can be created with no options, so tools can read its settings", () => {
    const plugin = notificationsPlugin();
    expect(plugin.optionsSchema?.map((field) => field.name)).toEqual(["email", "whatsapp", "slack", "telegram", "webhook", "manageInAdmin", "developerGuide", "encryptionKey", "manageAccess", "channelsAccess", "maxAttempts", "access"]);
    expect(plugin.adminEntry).toBe("@dyrected/plugin-notifications/admin");
  });

  it("asks for at least one channel and an https webhook when the config loads", () => {
    expect(() => testPlugin(() => notificationsPlugin({ manageInAdmin: false }))).toThrow(/at least one channel/);
    // With the admin on, a channel can be set up later on the Notifications page.
    expect(() => testPlugin(() => notificationsPlugin({}))).not.toThrow();
    expect(() => testPlugin(() => notificationsPlugin({ webhook: { url: "http://x.test" } }))).toThrow(/https/);
    expect(() => testPlugin(() => notificationsPlugin({ slack: { webhookUrl: "http://hooks.slack.com/x" } }))).toThrow(/Slack channel/);
    expect(() => testPlugin(() => notificationsPlugin({ webhook: { url: "http://localhost:4010/hook" } }))).not.toThrow();
  });
});
