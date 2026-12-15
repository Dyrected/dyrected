import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDyrectedApp } from "../app.js";
import { hashPassword } from "../auth/password.js";
import { defineCollection, defineConfig } from "../index.js";
import { auditOpenAccess } from "../utils/access-audit.js";
import { extractEmailLinks, sendEmail } from "../services/email.service.js";
import { resetOpenSetupWarning } from "../utils/setup-token.js";
import { InMemoryAdapter } from "./mocks.js";

const originalEnv = { ...process.env };

beforeEach(() => {
  process.env.DYRECTED_JWT_SECRET = "dyrected-test-secret";
  delete process.env.DYRECTED_SETUP_TOKEN;
  delete process.env.DYRECTED_EMAIL_DEV;
  resetOpenSetupWarning();
});

afterEach(() => {
  process.env = { ...originalEnv };
  vi.restoreAllMocks();
});

// The same rules `dyrected init` writes for the starter's `__admins` collection.
const starterAdmins = () =>
  defineCollection({
    slug: "__admins",
    auth: true,
    access: {
      read: "'admin' in user.roles",
      create: "'admin' in user.roles",
      update: "'admin' in user.roles",
      delete: "'admin' in user.roles",
    },
    fields: [
      { name: "name", type: "text" },
      {
        name: "roles",
        type: "select",
        options: ["admin", "editor"],
        defaultValue: "editor",
        access: {
          create: "'admin' in user.roles",
          update: "'admin' in user.roles",
        },
      },
    ] as any,
  } as any);

async function createApp(options: { withEmail?: boolean; seed?: boolean } = {}) {
  const db = new InMemoryAdapter();
  const emailSend = vi.fn().mockResolvedValue(undefined);
  if (options.seed) {
    const password = await hashPassword("correct-password");
    db.seed("__admins", [
      { id: "a1", email: "admin@example.com", password, roles: "admin", status: "active" },
      { id: "e1", email: "editor@example.com", password, roles: "editor", status: "active" },
    ]);
  }
  const app = await createDyrectedApp(
    defineConfig({
      collections: [starterAdmins()],
      globals: [],
      db,
      ...(options.withEmail === false ? {} : { email: { from: "t@example.com", send: emailSend } }),
    } as any),
  );

  const request = (path: string, init: { method?: string; body?: unknown; token?: string; headers?: Record<string, string> } = {}) =>
    app.request(`/api/collections/__admins${path}`, {
      method: init.method ?? "GET",
      headers: {
        "content-type": "application/json",
        ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
        ...(init.headers ?? {}),
      },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
  const login = async (email: string) =>
    (await (await request("/login", { method: "POST", body: { email, password: "correct-password" } })).json()).token as string;

  return { app, db, emailSend, request, login };
}

describe("first-user setup token", () => {
  it("does not mention a token when none is configured, and first-user works as before", async () => {
    const { request } = await createApp();

    const init = await (await request("/init")).json();
    expect(init).toEqual({ initialized: false });

    const res = await request("/first-user", {
      method: "POST",
      body: { email: "owner@example.com", password: "a-long-password", name: "Owner" },
    });
    expect(res.status).toBe(200);
  });

  it("reports setupTokenRequired while the collection is empty", async () => {
    process.env.DYRECTED_SETUP_TOKEN = "s3cret-setup";
    const { request } = await createApp();

    expect(await (await request("/init")).json()).toEqual({
      initialized: false,
      setupTokenRequired: true,
    });
  });

  it("stops reporting it once an admin exists", async () => {
    process.env.DYRECTED_SETUP_TOKEN = "s3cret-setup";
    const { request } = await createApp({ seed: true });

    expect(await (await request("/init")).json()).toEqual({ initialized: true });
  });

  it("refuses to create the first account without the token or with a wrong one", async () => {
    process.env.DYRECTED_SETUP_TOKEN = "s3cret-setup";
    const { request, db } = await createApp();
    const account = { email: "owner@example.com", password: "a-long-password" };

    const missing = await request("/first-user", { method: "POST", body: account });
    const wrong = await request("/first-user", {
      method: "POST",
      body: { ...account, setupToken: "not-the-token" },
    });

    for (const res of [missing, wrong]) {
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe("SETUP_TOKEN_INVALID");
    }
    expect((await db.find({ collection: "__admins", limit: 1 })).total).toBe(0);
  });

  it("creates the account with the token in the body and does not store the token", async () => {
    process.env.DYRECTED_SETUP_TOKEN = "s3cret-setup";
    const { request, db } = await createApp();

    const res = await request("/first-user", {
      method: "POST",
      body: { email: "owner@example.com", password: "a-long-password", setupToken: "s3cret-setup" },
    });

    expect(res.status).toBe(200);
    const stored = (await db.find({ collection: "__admins", limit: 1 })).docs[0] as Record<string, unknown>;
    expect(stored.email).toBe("owner@example.com");
    expect(stored).not.toHaveProperty("setupToken");
    expect(JSON.stringify(await res.json())).not.toContain("s3cret-setup");
  });

  it("also accepts the token in the x-dyrected-setup-token header", async () => {
    process.env.DYRECTED_SETUP_TOKEN = "s3cret-setup";
    const { request } = await createApp();

    const res = await request("/first-user", {
      method: "POST",
      headers: { "x-dyrected-setup-token": "s3cret-setup" },
      body: { email: "owner@example.com", password: "a-long-password" },
    });

    expect(res.status).toBe(200);
  });

  it("still refuses a second first-user once an account exists", async () => {
    process.env.DYRECTED_SETUP_TOKEN = "s3cret-setup";
    const { request } = await createApp({ seed: true });

    const res = await request("/first-user", {
      method: "POST",
      body: { email: "x@example.com", password: "a-long-password", setupToken: "s3cret-setup" },
    });

    expect(res.status).toBe(403);
  });
});

describe("email that cannot be sent", () => {
  it("sendEmail reports not-configured in production instead of success", async () => {
    process.env.NODE_ENV = "production";

    const result = await sendEmail({ collections: [], globals: [] } as any, {
      to: "a@example.com",
      type: "html",
      subject: "Hi",
      html: "<p>Hi</p>",
    } as any);

    expect(result).toEqual({ success: false, reason: "not-configured" });
  });

  it("sendEmail prints to the log in development and sends nothing", async () => {
    process.env.NODE_ENV = "development";

    const result = await sendEmail({ collections: [], globals: [] } as any, {
      to: "a@example.com",
      type: "html",
      subject: "Reset your password",
      html: '<a href="https://app.example.com/reset?token=abc&amp;x=1">Reset</a>',
    } as any);

    expect(result.success).toBe(true);
    expect(result.previewUrl).toBeUndefined();
  });

  it("extractEmailLinks returns the http(s) links in a message", () => {
    expect(
      extractEmailLinks(
        '<a href="https://a.example/x?y=1&amp;z=2">a</a><a href="mailto:me@x.com">m</a><a href=\'http://b.example\'>b</a><a href="https://a.example/x?y=1&amp;z=2">dup</a>',
      ),
    ).toEqual(["https://a.example/x?y=1&z=2", "http://b.example"]);
  });

  it("forgot-password and invite say the email was not sent when no transport exists in production", async () => {
    const { request, login } = await createApp({ withEmail: false, seed: true });
    const adminToken = await login("admin@example.com");
    process.env.NODE_ENV = "production";

    const reset = await (
      await request("/forgot-password", {
        method: "POST",
        token: adminToken,
        body: { email: "editor@example.com" },
      })
    ).json();
    expect(reset.emailSent).toBe(false);
    expect(reset.emailError).toMatch(/not configured/i);

    const invite = await (
      await request("/invite", {
        method: "POST",
        token: adminToken,
        body: { email: "new@example.com" },
      })
    ).json();
    expect(invite.emailSent).toBe(false);
    expect(invite.emailError).toMatch(/not configured/i);
    expect(invite.inviteUrl).toContain("inviteToken=");
  });

  it("shows an administrator that the email was sent", async () => {
    const { request, login, emailSend } = await createApp({ seed: true });

    const reset = await (
      await request("/forgot-password", {
        method: "POST",
        token: await login("admin@example.com"),
        body: { email: "editor@example.com" },
      })
    ).json();

    expect(reset.emailSent).toBe(true);
    expect(reset.emailError).toBeUndefined();
    expect(emailSend).toHaveBeenCalledTimes(1);
  });

  it("gives an anonymous caller the same answer for a registered and an unregistered email", async () => {
    const { request, emailSend } = await createApp({ seed: true });

    const known = await request("/forgot-password", { method: "POST", body: { email: "editor@example.com" } });
    const unknown = await request("/forgot-password", { method: "POST", body: { email: "nobody@example.com" } });

    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    const knownBody = await known.json();
    expect(knownBody).toEqual(await unknown.json());
    expect(knownBody).not.toHaveProperty("emailSent");
    expect(knownBody).not.toHaveProperty("emailError");
    // The registered account still gets its email.
    expect(emailSend).toHaveBeenCalledTimes(1);
  });

  it("does not reveal that email is unconfigured to an anonymous caller", async () => {
    const { request } = await createApp({ withEmail: false, seed: true });
    process.env.NODE_ENV = "production";

    const body = await (
      await request("/forgot-password", { method: "POST", body: { email: "editor@example.com" } })
    ).json();

    expect(body).not.toHaveProperty("emailError");
  });
});

describe("starter access rules", () => {
  it("keeps the account list private", async () => {
    const { request, login } = await createApp({ seed: true });

    expect((await request("")).status).toBe(403);
    expect((await request("", { token: await login("editor@example.com") })).status).toBe(403);
    expect((await request("", { token: await login("admin@example.com") })).status).toBe(200);
  });

  it("lets only an administrator create accounts or choose roles", async () => {
    const { request, login } = await createApp({ seed: true });

    const asEditor = await request("", {
      method: "POST",
      token: await login("editor@example.com"),
      body: { email: "x@example.com", password: "a-long-password", roles: "admin" },
    });
    expect(asEditor.status).toBe(403);

    const asAdmin = await request("", {
      method: "POST",
      token: await login("admin@example.com"),
      body: { email: "y@example.com", password: "a-long-password", roles: "editor" },
    });
    expect(asAdmin.status).toBe(201);
  });

  it("stops an editor from inviting an administrator", async () => {
    const { request, login } = await createApp({ seed: true });

    const res = await request("/invite", {
      method: "POST",
      token: await login("editor@example.com"),
      body: { email: "z@example.com", data: { roles: "admin" } },
    });

    expect(res.status).toBe(403);
  });
});

describe("open access audit", () => {
  const field = [{ name: "title", type: "text" }] as any;

  it("lists collections and globals that have no access block", () => {
    const report = auditOpenAccess({
      collections: [
        defineCollection({ slug: "posts", fields: field }),
        defineCollection({ slug: "pages", access: { read: true }, fields: field }),
      ],
      globals: [{ slug: "settings", fields: field } as any, { slug: "nav", access: { read: true }, fields: field } as any],
    } as any);

    expect(report.collections).toEqual(["posts"]);
    expect(report.globals).toEqual(["settings"]);
    expect(report.authCollectionsWithOpenRead).toEqual([]);
  });

  it("treats an auth collection with no read rule as open even when other rules are set", () => {
    const report = auditOpenAccess({
      collections: [
        defineCollection({ slug: "users", auth: true, access: { create: "user != null" }, fields: field }),
        defineCollection({ slug: "staff", auth: true, access: { read: "user != null" }, fields: field }),
      ],
      globals: [],
    } as any);

    expect(report.collections).toEqual([]);
    expect(report.authCollectionsWithOpenRead).toEqual(["users"]);
  });
});
