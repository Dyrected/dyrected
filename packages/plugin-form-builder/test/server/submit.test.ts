import { describe, expect, it, vi } from "vitest";
import { defineConfig } from "@dyrected/core";
import type { DyrectedConfig, ServerClient } from "@dyrected/core";
import { createDyrectedApp, createServerClient } from "@dyrected/core/server";
import { InMemoryAdapter } from "@dyrected/core/conformance";
import { testEndpoint } from "@dyrected/core/testing";
import { customCaptcha, formBuilderPlugin, FORMS, SUBMISSIONS, SUBMIT_ENDPOINT, type FormBuilderOptions } from "../../src/server/index.js";

const secrets = { FORM_BUILDER_SECRET: "shared-secret", CAPTCHA_SECRET: "captcha-secret" };
const now = () => Math.floor(Date.now() / 1000);

const contactFields = [
  { name: "fullName", label: "Full name", type: "text", required: true },
  { name: "email", label: "Email", type: "email", required: true },
  { name: "topic", label: "Topic", type: "select", options: [{ label: "Sales", value: "sales" }, { label: "Support", value: "support" }] },
];

async function setup(options: FormBuilderOptions = {}, form: Record<string, unknown> = {}) {
  const config = defineConfig({ db: new InMemoryAdapter(), collections: [], globals: [], plugins: [formBuilderPlugin(options)] }) as unknown as DyrectedConfig;
  const trusted: ServerClient = createServerClient(config as never, { allowOverrideAccess: true });
  await trusted.collection(FORMS).create({ name: "Contact us", fields: contactFields, ...form } as never, { overrideAccess: true });
  const send = (body: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    testEndpoint(config, SUBMIT_ENDPOINT, { body: { form: "contact-us", key: crypto.randomUUID(), timestamp: now(), ...body }, secrets, ...extra });
  const stored = async () => (await trusted.collection(SUBMISSIONS).find({}, { overrideAccess: true })).docs as Array<Record<string, any>>;
  return { config, send, stored, trusted };
}

const valid = { values: { fullName: "Ada Lovelace", email: "ADA@example.com", topic: "sales" } };

describe("submitting a form", () => {
  it("stores a valid submission with cleaned answers and answers 200", async () => {
    const { send, stored } = await setup();
    const res = await send(valid);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
    const [row] = await stored();
    expect(row.data).toEqual({ fullName: "Ada Lovelace", email: "ada@example.com", topic: "sales" });
    expect(row.status).toBe("new");
    expect(row.formName).toBe("Contact us");
  });

  it("makes the slug from the name", async () => {
    const { trusted } = await setup();
    const { docs } = await trusted.collection(FORMS).find({}, { overrideAccess: true });
    expect((docs[0] as any).slug).toBe("contact-us");
  });

  it("refuses an unsigned or wrongly signed call before it reaches the handler", async () => {
    const { send, stored } = await setup();
    expect((await send(valid, { badSignature: true })).status).toBe(401);
    expect(await stored()).toHaveLength(0);
  });

  it("tells the visitor which answers to fix, and stores nothing", async () => {
    const { send, stored } = await setup();
    const res = await send({ values: { fullName: "", email: "not-an-email", topic: "other" } });
    expect(res.status).toBe(422);
    const body = (await res.json()) as { code: string; fields: Record<string, string> };
    expect(body.code).toBe("invalid");
    expect(Object.keys(body.fields).sort()).toEqual(["email", "fullName", "topic"]);
    expect(await stored()).toHaveLength(0);
  });

  it("drops answers the form does not ask for", async () => {
    const { send, stored } = await setup();
    await send({ values: { ...valid.values, isAdmin: true } });
    expect((await stored())[0].data).not.toHaveProperty("isAdmin");
  });

  it("stores one submission when the same attempt arrives twice, and answers both the same", async () => {
    const { send, stored } = await setup();
    const first = await send({ ...valid, key: "attempt-1" });
    const second = await send({ ...valid, key: "attempt-1" });
    expect(second.status).toBe(first.status);
    expect(await stored()).toHaveLength(1);
  });

  it("answers 404 for a form that does not exist and 410 for one that is switched off", async () => {
    const { send } = await setup({}, { enabled: false });
    expect((await send({ ...valid, form: "missing" })).status).toBe(404);
    expect((await send(valid)).status).toBe(410);
  });

  it("refuses a submission signed too long ago", async () => {
    const { send } = await setup();
    const res = await send({ ...valid, timestamp: now() - 3600 });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "stale" });
  });

  it("quietly drops a submission that fills the decoy field", async () => {
    const { send, stored } = await setup();
    const res = await send({ ...valid, website: "http://spam.example" });
    expect(res.status).toBe(200);
    expect(await stored()).toHaveLength(0);
  });
});

describe("rate limits", () => {
  it("stops one visitor after the limit, and not another", async () => {
    const { send, stored } = await setup({ rateLimit: { max: 2, windowSeconds: 600 } });
    expect((await send({ ...valid, ip: "203.0.113.5" })).status).toBe(200);
    expect((await send({ ...valid, ip: "203.0.113.5" })).status).toBe(200);
    const blocked = await send({ ...valid, ip: "203.0.113.5" });
    expect(blocked.status).toBe(429);
    expect((await send({ ...valid, ip: "203.0.113.6" })).status).toBe(200);
    expect(await stored()).toHaveLength(3);
  });

  it("never stores the visitor's address, only a hash", async () => {
    const { send, stored } = await setup();
    await send({ ...valid, ip: "203.0.113.5" });
    const [row] = await stored();
    expect(JSON.stringify(row)).not.toContain("203.0.113.5");
    expect(row.visitor).toMatch(/^[0-9a-f]{64}$/);
  });

  it("can be switched off", async () => {
    const { send } = await setup({ rateLimit: false });
    for (let attempt = 0; attempt < 8; attempt++) expect((await send({ ...valid, ip: "203.0.113.5" })).status).toBe(200);
  });
});

describe("captcha", () => {
  const checks = vi.fn(async ({ token }: { token: string }) => token === "good");
  const provider = customCaptcha({ provider: "mine", siteKey: "pub", secret: "CAPTCHA_SECRET", verify: checks });

  it("refuses a missing or wrong answer and accepts a right one, for any provider", async () => {
    const { send, stored } = await setup({ captcha: provider }, { captcha: true });
    expect((await send(valid)).status).toBe(400);
    expect((await send({ ...valid, captchaToken: "bad" })).status).toBe(400);
    expect((await send({ ...valid, captchaToken: "good" })).status).toBe(200);
    expect(await stored()).toHaveLength(1);
  });

  it("checks the answers before spending the captcha, so a typo does not cost a second solve", async () => {
    checks.mockClear();
    const { send } = await setup({ captcha: provider }, { captcha: true });
    await send({ values: { fullName: "", email: "x", topic: "sales" }, captchaToken: "good" });
    expect(checks).not.toHaveBeenCalled();
  });

  it("does not ask for one on a form that has it switched off", async () => {
    const { send } = await setup({ captcha: provider }, { captcha: false });
    expect((await send(valid)).status).toBe(200);
  });

  it("refuses when the provider throws, instead of letting the submission through", async () => {
    const broken = customCaptcha({ provider: "mine", secret: "CAPTCHA_SECRET", verify: async () => { throw new Error("offline"); } });
    const { send, stored } = await setup({ captcha: broken }, { captcha: true });
    expect((await send({ ...valid, captchaToken: "good" })).status).toBe(400);
    expect(await stored()).toHaveLength(0);
  });

  it("gives the page the widget to show and never the secret", async () => {
    const { trusted } = await setup({ captcha: provider }, { captcha: true });
    const { docs } = await trusted.collection(FORMS).find({}, { overrideAccess: true });
    expect((docs[0] as any).captchaWidget).toEqual({ provider: "mine", siteKey: "pub" });
    expect(JSON.stringify(docs[0])).not.toContain("captcha-secret");
  });
});

describe("onSubmit", () => {
  it("runs after the answers are stored, with the form and the cleaned answers", async () => {
    const onSubmit = vi.fn();
    const { send } = await setup({ onSubmit });
    await send(valid);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const event = onSubmit.mock.calls[0][0];
    expect(event.form.slug).toBe("contact-us");
    expect(event.submission.values.email).toBe("ada@example.com");
  });

  it("does not fail the visitor when it throws", async () => {
    const { send, stored } = await setup({ onSubmit: () => { throw new Error("crm down"); } });
    expect((await send(valid)).status).toBe(200);
    expect(await stored()).toHaveLength(1);
  });
});

describe("who can touch the data over the API", () => {
  it("lets nobody create a submission without the endpoint", async () => {
    const { config } = await setup();
    const app = await createDyrectedApp(config);
    const res = await app.request(`/api/collections/${SUBMISSIONS}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ form: "x", data: {} }) });
    expect([401, 403]).toContain(res.status);
  });

  it("lets the public read a form but not the submissions", async () => {
    const { config } = await setup();
    const app = await createDyrectedApp(config);
    expect((await app.request(`/api/collections/${FORMS}`)).status).toBe(200);
    expect([401, 403]).toContain((await app.request(`/api/collections/${SUBMISSIONS}`)).status);
  });

  it("lets signed-in staff read, update and delete submissions, but not other services or anonymous callers", async () => {
    const { config, send } = await setup();
    await send(valid);
    const client: ServerClient = createServerClient(config as never);
    const staffUser = { id: "u1", email: "admin@example.com" } as any;
    const otherService = { id: "s1", service: "other/webhook" } as any;

    // Staff can list, update, and delete — Regression guard for JEXL && / || precedence.
    const found = await client.collection(SUBMISSIONS).find({}, { user: staffUser });
    expect(found.docs).toHaveLength(1);
    const id = (found.docs[0] as any).id;
    await client.collection(SUBMISSIONS).update(id, { status: "read" } as never, { user: staffUser });
    await expect(client.collection(SUBMISSIONS).create({ form: "x", data: {} } as never, { user: staffUser })).rejects.toThrow();

    // Other services and anonymous callers cannot read.
    await expect(client.collection(SUBMISSIONS).find({}, { user: otherService })).rejects.toThrow();
    await expect(client.collection(SUBMISSIONS).find({})).rejects.toThrow();

    await client.collection(SUBMISSIONS).delete(id, undefined, { user: staffUser });
    expect((await client.collection(SUBMISSIONS).find({}, { user: staffUser })).docs).toHaveLength(0);
  });
});

describe("file fields", () => {
  const pdf = (bytes = "%PDF-1.4 resume") => ({ name: "cv.pdf", type: "application/pdf", data: Buffer.from(bytes).toString("base64") });
  const fields = [{ name: "fullName", label: "Name", type: "text", required: true }, { name: "cv", label: "CV", type: "file", required: true, accept: "application/pdf" }];

  async function withMedia(mediaAccess: Record<string, string> = { create: "user != null && user.service == 'form-builder/submit'", delete: "user != null && user.service == 'form-builder/submit'", read: "true" }, options: FormBuilderOptions = {}, form: Record<string, unknown> = {}) {
    const stored = new Map<string, Uint8Array>();
    const storage = {
      upload: async ({ filename, buffer, mimeType }: any) => (stored.set(filename, buffer), { filename, mimeType, url: `https://cdn.test/${filename}`, filesize: buffer.byteLength }),
      delete: async ({ filename }: any) => void stored.delete(filename),
      getURL: ({ filename }: any) => `https://cdn.test/${filename}`,
    };
    const config = defineConfig({
      db: new InMemoryAdapter(),
      storage: storage as never,
      collections: [{ slug: "media", upload: true, access: mediaAccess, fields: [{ name: "alt", type: "text" }] } as never],
      globals: [],
      plugins: [formBuilderPlugin(options)],
    }) as unknown as DyrectedConfig;
    const trusted: ServerClient = createServerClient(config as never, { allowOverrideAccess: true });
    await trusted.collection(FORMS).create({ name: "Apply", fields, ...form } as never, { overrideAccess: true });
    const send = (body: Record<string, unknown>) =>
      testEndpoint(config, SUBMIT_ENDPOINT, { body: { form: "apply", key: crypto.randomUUID(), timestamp: now(), ...body }, secrets });
    const media = async () => (await trusted.collection("media").find({}, { overrideAccess: true })).docs as Array<Record<string, any>>;
    const submissions = async () => (await trusted.collection(SUBMISSIONS).find({}, { overrideAccess: true })).docs as Array<Record<string, any>>;
    return { send, media, submissions, stored };
  }

  it("stores the file in media and keeps its id on the submission", async () => {
    const { send, media, submissions, stored } = await withMedia();
    const res = await send({ values: { fullName: "Ada", cv: [pdf()] } });
    expect(res.status).toBe(200);
    const [doc] = await media();
    expect(doc).toMatchObject({ mimeType: "application/pdf", alt: "Apply: CV" });
    expect((await submissions())[0].data.cv).toEqual([doc.id]);
    expect(stored.size).toBe(1);
  });

  it("refuses a file whose bytes are not the type it claims, and stores nothing", async () => {
    const { send, media, submissions } = await withMedia();
    const res = await send({ values: { fullName: "Ada", cv: [pdf("MZ this is an executable")] } });
    expect(res.status).toBe(422);
    expect(await media()).toHaveLength(0);
    expect(await submissions()).toHaveLength(0);
  });

  it("refuses the wrong type or an oversized file before storing anything", async () => {
    const { send, media } = await withMedia();
    expect((await send({ values: { fullName: "Ada", cv: [{ name: "a.png", type: "image/png", data: "iVBORw0KGgo=" }] } })).status).toBe(422);
    const big = { ...pdf(), data: Buffer.concat([Buffer.from("%PDF"), Buffer.alloc(3.5 * 1024 * 1024)]).toString("base64") };
    expect((await send({ values: { fullName: "Ada", cv: [big] } })).status).toBe(422);
    expect(await media()).toHaveLength(0);
  });

  it("does not touch media when the captcha fails", async () => {
    const provider = customCaptcha({ provider: "mine", secret: "CAPTCHA_SECRET", verify: async () => false });
    const { send, media, submissions } = await withMedia(undefined, { captcha: provider }, { captcha: true });
    const res = await send({ values: { fullName: "Ada", cv: [pdf()] }, captchaToken: "anything" });
    expect(res.status).toBe(400);
    expect(await media()).toHaveLength(0);
    expect(await submissions()).toHaveLength(0);
  });

  it("says what to fix when media does not let the form builder create files", async () => {
    const { send, media, submissions } = await withMedia({ create: "user != null && user.service == null", read: "true" });
    const res = await send({ values: { fullName: "Ada", cv: [pdf()] } });
    expect(res.status).toBe(503);
    expect(await media()).toHaveLength(0);
    expect(await submissions()).toHaveLength(0);
  });
});
