import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineConfig, secretRef } from "@dyrected/core";
import { createDyrectedApp, createServerClient } from "@dyrected/core/server";
import type { ServerClient } from "@dyrected/core";
import { testPlugin } from "@dyrected/core/testing";
import { InMemoryAdapter } from "@dyrected/core/conformance";
import { notificationsPlugin } from "../../src/server/index.js";
import { MESSAGES } from "../../src/server/deliver.js";
import { CHANNELS } from "../../src/server/store.js";
import { sendEmailChannel, sendSmtp } from "../../src/server/channels/index.js";
import type { NotificationsOptions } from "../../src/shared/types.js";

const sendMail = vi.fn(async (_mail: Record<string, unknown>) => ({ messageId: "x" }));
const close = vi.fn();
const createTransport = vi.fn((_options: Record<string, unknown>) => ({ sendMail, close }));
vi.mock("nodemailer", () => ({ default: { createTransport: (options: Record<string, unknown>) => createTransport(options) } }));

const message = { id: "1", channel: "email" as const, to: "ada@example.com", subject: "Hi", body: "Hello Ada" };
const trusted = { overrideAccess: true };
const KEY = "a-long-encryption-key-for-the-tests-0123456789";
const smtp = { host: "smtp.ethereal.email", port: 587, user: "ada@ethereal.email", pass: "pw" };

beforeEach(() => {
  sendMail.mockClear();
  close.mockClear();
  createTransport.mockClear();
  sendMail.mockResolvedValue({ messageId: "x" });
});

describe("sending by SMTP", () => {
  it("connects to the host with the login and sends plain text", async () => {
    await sendSmtp(message, { from: "Shop <shop@example.com>" }, smtp, "pw");
    expect(createTransport.mock.calls[0]![0]).toMatchObject({
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
      auth: { user: "ada@ethereal.email", pass: "pw" },
    });
    expect(sendMail).toHaveBeenCalledWith({ from: "Shop <shop@example.com>", to: "ada@example.com", subject: "Hi", text: "Hello Ada" });
    expect(close).toHaveBeenCalled();
  });

  it("picks port 465 for TLS from the start and 587 otherwise, and sends no login when there is no user", async () => {
    await sendSmtp(message, { from: "a@b.co" }, { host: "mail.test", secure: true }, undefined);
    expect(createTransport.mock.calls[0]![0]).toMatchObject({ port: 465, secure: true });
    expect(createTransport.mock.calls[0]![0]).not.toHaveProperty("auth");
    await sendSmtp(message, { from: "a@b.co" }, { host: "mail.test" }, undefined);
    expect(createTransport.mock.calls[1]![0]).toMatchObject({ port: 587, secure: false });
  });

  it("says which server refused and why, never the password, and still closes the connection", async () => {
    sendMail.mockRejectedValueOnce(new Error("Invalid login: 535 Authentication failed"));
    const failed = sendSmtp(message, { from: "a@b.co" }, smtp, "super-secret-pw");
    await expect(failed).rejects.toThrow("SMTP server smtp.ethereal.email refused the message: Invalid login: 535 Authentication failed");
    await failed.catch((error: Error) => expect(error.message).not.toContain("super-secret-pw"));
    expect(close).toHaveBeenCalled();
  });

  it("sends through Resend when the channel has no smtp, and refuses when it has no key", async () => {
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await sendEmailChannel(message, { from: "a@b.co", apiKey: "re_key" }, "re_key");
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toBe("https://api.resend.com/emails");
    await expect(sendEmailChannel(message, { from: "a@b.co", apiKey: "" }, undefined)).rejects.toThrow(/no Resend API key/);
    vi.unstubAllGlobals();
  });
});

describe("an SMTP channel set in code", () => {
  it("declares its host and the password's secret name, and not Resend", () => {
    const { config } = testPlugin(() =>
      notificationsPlugin({ manageInAdmin: false, email: { from: "Shop <shop@example.com>", smtp: { ...smtp, pass: secretRef("SMTP_PASS") } } }),
    );
    expect(config.pluginState!.plugins[0]!.permissions).toMatchObject({ egress: ["smtp.ethereal.email"], secrets: ["SMTP_PASS"] });
  });

  it("needs exactly one of apiKey and smtp, a host, and a password for a user", () => {
    const build = (email: unknown) => () => testPlugin(() => notificationsPlugin({ email, manageInAdmin: false } as NotificationsOptions));
    expect(build({ from: "a@b.co" })).toThrow(/apiKey.*or an `smtp`/);
    expect(build({ from: "a@b.co", apiKey: "k", smtp })).toThrow(/more than one provider/);
    expect(build({ from: "a@b.co", smtp: { port: 25 } })).toThrow();
    expect(build({ from: "a@b.co", smtp: { host: "  " } })).toThrow(/smtp.host/);
    expect(build({ from: "a@b.co", smtp: { host: "mail.test", user: "ada" } })).toThrow(/smtp.pass/);
    expect(build({ from: "a@b.co", smtp: { host: "mail.test" } })).not.toThrow();
  });
});

async function app(options: NotificationsOptions = {}) {
  const config = defineConfig({
    db: new InMemoryAdapter(),
    collections: [{ slug: "orders", fields: [{ name: "email", type: "text" }] }],
    globals: [],
    plugins: [notificationsPlugin({ encryptionKey: KEY, ...options })],
  });
  await createDyrectedApp(config as never);
  const server = createServerClient(config as never, { allowOverrideAccess: true }) as unknown as ServerClient;
  const deliver = async () => {
    const task = (config.tasks ?? []).find((candidate: { name: string }) => candidate.name === "notifications:deliver");
    await (task as unknown as { run(context: { signal: AbortSignal }): Promise<void> }).run({ signal: new AbortController().signal });
  };
  const table = (slug: string) => server.collection(slug) as unknown as {
    find(args?: object, call?: object): Promise<{ docs: Array<Record<string, any>> }>;
    create(data: Record<string, unknown>, call?: object): Promise<Record<string, any>>;
  };
  return { deliver, table };
}

describe("an SMTP channel saved in the admin", () => {
  const saved = { name: "Ethereal", channel: "email", from: "Shop <shop@example.com>", host: "smtp.ethereal.email", port: 587, user: "ada@ethereal.email", secret: "pw" };

  it("needs a host or a Resend key, a password when it has a user, and a sane port", async () => {
    const { table } = await app();
    await expect(table(CHANNELS).create({ name: "Mail", channel: "email", from: "a@b.co" }, trusted)).rejects.toThrow(/Resend API key, or an SMTP host/);
    await expect(table(CHANNELS).create({ name: "Mail", channel: "email", from: "a@b.co", host: "mail.test", user: "ada" }, trusted)).rejects.toThrow(/password/);
    await expect(table(CHANNELS).create({ name: "Mail", channel: "email", from: "a@b.co", host: "mail.test", port: 70000 }, trusted)).rejects.toThrow(/port/);
    await expect(table(CHANNELS).create({ name: "Local relay", channel: "email", from: "a@b.co", host: "localhost" }, trusted)).resolves.toBeTruthy();
  });

  it("is used to send, with the password decrypted only then", async () => {
    const { table, deliver } = await app();
    const created = await table(CHANNELS).create(saved, trusted);
    expect(created.secret).toMatch(/^enc:/);
    await table(MESSAGES).create({ channel: "email", to: "ada@example.com", subject: "Hi", body: "Hello", status: "pending", attempts: 0 }, trusted);
    await deliver();
    expect(createTransport.mock.calls[0]![0]).toMatchObject({ host: "smtp.ethereal.email", auth: { user: "ada@ethereal.email", pass: "pw" } });
    expect((await table(MESSAGES).find({}, trusted)).docs[0]).toMatchObject({ status: "sent" });
  });

  it("is told apart from a Resend channel by its host, so each message uses the one it names", async () => {
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const { table, deliver } = await app();
    await table(CHANNELS).create(saved, trusted);
    await table(CHANNELS).create({ name: "Resend", channel: "email", from: "a@b.co", secret: "re_key" }, trusted);
    await table(MESSAGES).create({ channel: "email", destination: "Resend", to: "ada@example.com", body: "Hello", status: "pending", attempts: 0 }, trusted);
    await deliver();
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toBe("https://api.resend.com/emails");
    expect(createTransport).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("records the server's reason when sending fails, so it shows in the log", async () => {
    sendMail.mockRejectedValue(new Error("connect ECONNREFUSED 127.0.0.1:587"));
    const { table, deliver } = await app();
    await table(CHANNELS).create(saved, trusted);
    await table(MESSAGES).create({ channel: "email", to: "ada@example.com", body: "Hello", status: "pending", attempts: 0 }, trusted);
    await deliver();
    expect((await table(MESSAGES).find({}, trusted)).docs[0]?.lastError).toMatch(/smtp.ethereal.email refused the message: connect ECONNREFUSED/);
  });
});
