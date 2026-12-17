import { afterEach, describe, expect, it, vi } from "vitest";
import { defineConfig } from "@dyrected/core";
import { createDyrectedApp, createServerClient } from "@dyrected/core/server";
import type { ServerClient } from "@dyrected/core";
import { testPlugin, testPluginAdmin } from "@dyrected/core/testing";
import { InMemoryAdapter } from "@dyrected/core/conformance";
import { notificationsPlugin } from "../index.js";
import { backoffMs, deliverPending, enqueueNotification, MESSAGES } from "../deliver.js";
import { sendEmail, sendWebhook, sendWhatsApp } from "../channels.js";

const options = {
  email: { from: "Shop <shop@example.com>", apiKey: "re_key" },
  webhook: { url: "https://hooks.example.com/in", secret: "shh" },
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
    await sendWebhook({ ...message, channel: "webhook", to: "x" }, options.webhook, "shh");
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>)["X-Dyrected-Signature"]).toMatch(/^[a-f0-9]{64}$|^sha256=/);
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

  it("registers every component its config refers to", async () => {
    const { registered, unused } = await testPluginAdmin(() => notificationsPlugin(options), { admin: () => import("../admin.js") });
    expect(registered.map((r) => r.key).sort()).toEqual(["notifications.composeForm", "notifications.outbox"]);
    expect(unused).toEqual([]);
  });

  it("keeps the admin UI out of the config entry, so server bundlers never reach it", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(new URL("../index.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/from\s+["']\.\/admin|import\(\s*["']\.\/admin/);
  });

  it("can be created with no options, so tools can read its settings", () => {
    const plugin = notificationsPlugin();
    expect(plugin.optionsSchema?.map((field) => field.name)).toEqual(["email", "whatsapp", "webhook", "maxAttempts", "access"]);
    expect(plugin.adminEntry).toBe("@dyrected/plugin-notifications/admin");
  });

  it("asks for at least one channel and an https webhook when the config loads", () => {
    expect(() => testPlugin(() => notificationsPlugin({}))).toThrow(/at least one channel/);
    expect(() => testPlugin(() => notificationsPlugin({ webhook: { url: "http://x.test" } }))).toThrow(/https/);
    expect(() => testPlugin(() => notificationsPlugin({ webhook: { url: "http://localhost:4010/hook" } }))).not.toThrow();
  });
});
