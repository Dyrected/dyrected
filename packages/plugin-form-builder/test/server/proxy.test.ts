import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { defineConfig } from "@dyrected/core";
import type { DyrectedConfig, ServerClient } from "@dyrected/core";
import { createDyrectedApp, createServerClient } from "@dyrected/core/server";
import { InMemoryAdapter } from "@dyrected/core/conformance";
import { notificationsPlugin } from "../../../plugin-notifications/src/server/index.js";
import { formBuilderPlugin, FORMS, SUBMISSIONS } from "../../src/server/index.js";
import {
  createNextSubmitHandler,
  createNuxtSubmitHandler,
  extractVisitorIp,
  forwardFormSubmission,
  signFormSubmission,
} from "../../src/server/proxy.js";

const SECRET = "shared-signing-secret";
const secrets = { resolve: async (name: string) => (name === "FORM_BUILDER_SECRET" ? SECRET : undefined) };

async function createTestApp(extraPlugins: unknown[] = [], formOverride: Record<string, unknown> = {}) {
  const mediaStore = new Map<string, Uint8Array>();
  const storage = {
    upload: async ({ filename, buffer, mimeType }: any) => {
      mediaStore.set(filename, buffer);
      return { filename, mimeType, url: `https://cdn.test/${filename}`, filesize: buffer.byteLength };
    },
    delete: async ({ filename }: any) => {
      mediaStore.delete(filename);
    },
    getURL: ({ filename }: any) => `https://cdn.test/${filename}`,
  };

  const config = defineConfig({
    db: new InMemoryAdapter(),
    storage: storage as never,
    secrets: secrets as never,
    collections: [
      {
        slug: "media",
        upload: true,
        access: {
          read: "true",
          create: "user != null && user.service == 'form-builder/submit'",
          delete: "user != null && user.service == 'form-builder/submit'",
        },
        fields: [{ name: "alt", type: "text" }],
      } as never,
    ],
    globals: [],
    plugins: [formBuilderPlugin(), ...(extraPlugins as never[])],
  }) as unknown as DyrectedConfig;

  const app = await createDyrectedApp(config);
  const trusted: ServerClient = createServerClient(config as never, { allowOverrideAccess: true });
  await trusted.collection(FORMS).create(
    {
      name: "Contact us",
      fields: [
        { name: "fullName", label: "Full name", type: "text", required: true },
        { name: "email", label: "Email", type: "email", required: true },
        { name: "cv", label: "CV", type: "file", accept: "application/pdf" },
      ],
      ...formOverride,
    } as never,
    { overrideAccess: true },
  );

  const appFetch: typeof globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
    return app.request(`${url.pathname}${url.search}`, init);
  };

  const submissions = async () => (await trusted.collection(SUBMISSIONS).find({}, { overrideAccess: true })).docs as Array<Record<string, any>>;
  const media = async () => (await trusted.collection("media").find({}, { overrideAccess: true })).docs as Array<Record<string, any>>;

  return { app, config, trusted, appFetch, submissions, media };
}

describe("proxy helpers", () => {
  it("extracts visitor IP in priority order", () => {
    expect(extractVisitorIp(new Headers({ "cf-connecting-ip": "1.1.1.1", "x-real-ip": "2.2.2.2", "x-forwarded-for": "3.3.3.3, 4.4.4.4" }))).toBe("1.1.1.1");
    expect(extractVisitorIp({ "x-real-ip": "2.2.2.2", "x-forwarded-for": "3.3.3.3" })).toBe("2.2.2.2");
    expect(extractVisitorIp({ "x-forwarded-for": ["3.3.3.3, 4.4.4.4"] })).toBe("3.3.3.3");
    expect(extractVisitorIp({})).toBeUndefined();
  });

  it("signs payloads with HMAC-SHA256 hex digest", async () => {
    const signed = await signFormSubmission(
      { form: "contact-us", key: "k1", values: { fullName: "Ada" }, timestamp: 1700000000 },
      SECRET,
    );
    expect(signed.headers["x-form-builder-signature"]).toMatch(/^[0-9a-f]{64}$/);
    expect(signed.headers["content-type"]).toBe("application/json");
    expect(JSON.parse(signed.body)).toMatchObject({ form: "contact-us", key: "k1" });
  });

  it("forwards JSON submissions through Next handler and preserves visitor IP", async () => {
    const { appFetch, submissions } = await createTestApp();
    const handler = createNextSubmitHandler({ dyrectedUrl: "http://dyrected.local", secret: SECRET, fetch: appFetch });
    const req = new Request("http://site.local/api/forms/submit", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.7, 10.0.0.1" },
      body: JSON.stringify({ form: "contact-us", key: "next-1", values: { fullName: "Ada", email: "ada@example.com" } }),
    });
    const res = await handler(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
    const rows = await submissions();
    expect(rows).toHaveLength(1);
    expect(rows[0].data).toEqual({ fullName: "Ada", email: "ada@example.com" });
    expect(rows[0].visitor).toMatch(/^[0-9a-f]{64}$/);
  });

  it("forwards multipart file submissions through Next handler into media", async () => {
    const { appFetch, submissions, media } = await createTestApp();
    const handler = createNextSubmitHandler({ dyrectedUrl: "http://dyrected.local", secret: SECRET, fetch: appFetch });
    const formData = new FormData();
    formData.set("form", "contact-us");
    formData.set("key", "next-file-1");
    formData.set("values", JSON.stringify({ fullName: "Grace", email: "grace@example.com" }));
    formData.set("cv", new File([new Uint8Array(Buffer.from("%PDF-1.4 grace"))], "grace.pdf", { type: "application/pdf" }));
    const req = new Request("http://site.local/api/forms/submit", { method: "POST", body: formData });
    const res = await handler(req);
    expect(res.status).toBe(200);
    const [fileDoc] = await media();
    expect(fileDoc).toMatchObject({ mimeType: "application/pdf", alt: "Contact us: CV" });
    expect((await submissions())[0].data.cv).toEqual([fileDoc.id]);
  });

  it("rejects oversized multipart uploads with 422 before forwarding", async () => {
    const spy = vi.fn();
    const formData = new FormData();
    formData.set("form", "contact-us");
    formData.set("key", "big-1");
    formData.set("values", JSON.stringify({ fullName: "Big" }));
    formData.set("cv", new File([new Uint8Array(3.5 * 1024 * 1024)], "big.pdf", { type: "application/pdf" }));
    const req = new Request("http://site.local/api/forms/submit", { method: "POST", body: formData });
    const result = await forwardFormSubmission({ request: req, dyrectedUrl: "http://dyrected.local", secret: SECRET, fetch: spy });
    expect(result.status).toBe(422);
    expect(result.body).toMatchObject({ ok: false, code: "invalid" });
    expect(spy).not.toHaveBeenCalled();
  });

  it("rejects submissions signed with the wrong secret with 401", async () => {
    const { appFetch, submissions } = await createTestApp();
    const handler = createNextSubmitHandler({ dyrectedUrl: "http://dyrected.local", secret: "wrong-secret", fetch: appFetch });
    const req = new Request("http://site.local/api/forms/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ form: "contact-us", key: "bad-1", values: { fullName: "Eve", email: "eve@example.com" } }),
    });
    const res = await handler(req);
    expect(res.status).toBe(401);
    expect(await submissions()).toHaveLength(0);
  });

  it("supports Nuxt/Nitro H3 node events", async () => {
    const { appFetch, submissions } = await createTestApp();
    const handler = createNuxtSubmitHandler({ dyrectedUrl: "http://dyrected.local", secret: SECRET, fetch: appFetch });
    const payload = JSON.stringify({ form: "contact-us", key: "nuxt-1", values: { fullName: "Linus", email: "linus@example.com" } });
    const req = Object.assign(Readable.from([Buffer.from(payload)]), {
      method: "POST",
      url: "/api/forms/submit",
      headers: { host: "site.local", "content-type": "application/json", "x-real-ip": "203.0.113.99" },
    });
    const res = { statusCode: 200, setHeader: vi.fn() };
    const body = await handler({ node: { req, res } });
    expect(res.statusCode).toBe(200);
    expect(body).toMatchObject({ ok: true });
    expect(await submissions()).toHaveLength(1);
  });

  it("triggers notificationsPlugin rules when formBuilderPlugin runs first", async () => {
    const notif = notificationsPlugin({
      webhook: { url: "https://hooks.example.test/form", secret: "hook-secret" },
      notify: [
        {
          name: "New contact submission",
          collection: SUBMISSIONS,
          on: "create",
          channel: "webhook",
          to: "https://hooks.example.test/form",
          body: "From {{ doc.data.email }}",
        },
      ],
    });
    const { appFetch, trusted } = await createTestApp([notif]);
    const handler = createNextSubmitHandler({ dyrectedUrl: "http://dyrected.local", secret: SECRET, fetch: appFetch });
    const req = new Request("http://site.local/api/forms/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ form: "contact-us", key: "notif-1", values: { fullName: "Ada", email: "ada@example.com" } }),
    });
    const res = await handler(req);
    expect(res.status).toBe(200);
    const messages = (await trusted.collection("notifications_messages").find({}, { overrideAccess: true })).docs as Array<Record<string, any>>;
    expect(messages).toHaveLength(1);
    expect(messages[0].body).toContain("ada@example.com");
  });
});
