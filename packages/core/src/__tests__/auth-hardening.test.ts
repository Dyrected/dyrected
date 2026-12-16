import { describe, expect, it, vi } from "vitest";
import { createDyrectedApp } from "../app.js";
import { hashPassword } from "../auth/password.js";
import { defineCollection, defineConfig } from "../index.js";
import { InMemoryAdapter } from "./mocks.js";

const isAdmin = ({ user }: { user?: { roles?: string[] } }) =>
  Boolean(user?.roles?.includes("admin"));

async function createApp(options: {
  collectionOverrides?: Record<string, unknown>;
  authOverrides?: Record<string, unknown>;
  config?: Record<string, unknown>;
  rolesField?: Record<string, unknown>;
} = {}) {
  process.env.DYRECTED_JWT_SECRET = "dyrected-test-secret";
  delete process.env.DYRECTED_ADMIN_URL;

  const db = new InMemoryAdapter();
  const emailSend = vi.fn().mockResolvedValue(undefined);
  const password = await hashPassword("correct-password");
  db.seed("users", [
    { id: "admin_1", email: "admin@example.com", password, roles: ["admin"], status: "active" },
    { id: "editor_1", email: "editor@example.com", password, roles: ["editor"], status: "active" },
  ]);

  const app = await createDyrectedApp(
    defineConfig({
      collections: [
        defineCollection({
          slug: "users",
          auth: { ...(options.authOverrides ?? {}) } as any,
          fields: [
            { name: "name", type: "text" },
            {
              name: "roles",
              type: "select",
              hasMany: true,
              options: ["admin", "editor"],
              ...(options.rolesField ?? {}),
            },
            { name: "status", type: "text" },
          ],
          ...(options.collectionOverrides ?? {}),
        } as any),
      ],
      globals: [],
      db,
      email: { from: "test@example.com", send: emailSend },
      ...(options.config ?? {}),
    } as any),
  );

  async function login(email: string) {
    const res = await app.request("/api/collections/users/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: "correct-password" }),
    });
    return (await res.json()).token as string;
  }

  function post(path: string, body: unknown, token?: string) {
    return app.request(`/api/collections/users${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  return { app, db, emailSend, login, post };
}

describe("forgot-password: reset token disclosure", () => {
  it("never returns the token to an anonymous caller", async () => {
    const { post, emailSend } = await createApp();

    const res = await post("/forgot-password", {
      email: "admin@example.com",
      sendEmail: false,
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("ADMIN_REQUIRED");
    expect(body.token).toBeUndefined();
    expect(body.resetUrl).toBeUndefined();
    expect(emailSend).not.toHaveBeenCalled();
  });

  it("refuses a signed-in non-admin the same way", async () => {
    const { post, login } = await createApp();
    const editorToken = await login("editor@example.com");

    const res = await post(
      "/forgot-password",
      { email: "admin@example.com", sendEmail: false },
      editorToken,
    );

    expect(res.status).toBe(403);
    expect((await res.json()).token).toBeUndefined();
  });

  it("refuses an anonymous caller whether or not the email exists", async () => {
    const { post } = await createApp();

    const known = await post("/forgot-password", { email: "admin@example.com", sendEmail: false });
    const unknown = await post("/forgot-password", { email: "nobody@example.com", sendEmail: false });

    expect(known.status).toBe(unknown.status);
    expect(await known.json()).toEqual(await unknown.json());
  });

  it("still returns the token to an administrator", async () => {
    const { post, login, emailSend } = await createApp();
    const adminToken = await login("admin@example.com");

    const res = await post(
      "/forgot-password",
      { email: "editor@example.com", sendEmail: false },
      adminToken,
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.token).toEqual(expect.any(String));
    expect(body.resetUrl).toContain("token=");
    expect(emailSend).not.toHaveBeenCalled();
  });

  it("keeps the normal flow working for anonymous callers: email is sent and no token is returned", async () => {
    const { post, emailSend } = await createApp();

    const res = await post("/forgot-password", { email: "admin@example.com" });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.token).toBeUndefined();
    expect(body.resetUrl).toBeUndefined();
    expect(emailSend).toHaveBeenCalledTimes(1);
  });
});

describe("emailed link origins", () => {
  it("rejects a reset link that points at another site, before looking the account up", async () => {
    const { post, emailSend } = await createApp();

    const known = await post("/forgot-password", {
      email: "admin@example.com",
      resetUrl: "https://evil.example/reset",
    });
    const unknown = await post("/forgot-password", {
      email: "nobody@example.com",
      resetUrl: "https://evil.example/reset",
    });

    expect(known.status).toBe(400);
    expect((await known.json()).code).toBe("INVALID_ACTION_URL");
    expect(unknown.status).toBe(400);
    expect(emailSend).not.toHaveBeenCalled();
  });

  it("rejects non-http links and non-string values", async () => {
    const { post } = await createApp();

    for (const resetUrl of ["javascript:alert(1)", { a: 1 }, 42]) {
      const res = await post("/forgot-password", { email: "admin@example.com", resetUrl });
      expect(res.status).toBe(400);
    }
  });

  it("accepts a relative link and a link on the request origin", async () => {
    const { post, emailSend } = await createApp();

    const relative = await post("/forgot-password", {
      email: "admin@example.com",
      resetUrl: "/admin/reset-password",
    });
    const sameOrigin = await post("/forgot-password", {
      email: "admin@example.com",
      resetUrl: "http://localhost/admin/reset-password",
    });

    expect(relative.status).toBe(200);
    expect(sameOrigin.status).toBe(200);
    expect(emailSend).toHaveBeenCalledTimes(2);
    expect(emailSend.mock.calls[0][0].html).toContain("http://localhost/admin/reset-password?token=");
  });

  it("accepts origins from cors.origins, admin.siteUrl and auth.allowedActionOrigins", async () => {
    const { post } = await createApp({
      config: {
        cors: { origins: ["https://www.example.com"] },
        admin: { siteUrl: "https://site.example.com" },
      },
      authOverrides: { allowedActionOrigins: ["https://app.example.com"] },
    });

    for (const origin of [
      "https://www.example.com",
      "https://site.example.com",
      "https://app.example.com",
    ]) {
      const res = await post("/forgot-password", {
        email: "admin@example.com",
        resetUrl: `${origin}/reset`,
      });
      expect(res.status, origin).toBe(200);
    }

    const rejected = await post("/forgot-password", {
      email: "admin@example.com",
      resetUrl: "https://evil.example/reset",
    });
    expect(rejected.status).toBe(400);
  });

  it("does not treat a wildcard cors origin as permission to link anywhere", async () => {
    const { post } = await createApp({ config: { cors: { origins: ["*"] } } });

    const res = await post("/forgot-password", {
      email: "admin@example.com",
      resetUrl: "https://evil.example/reset",
    });

    expect(res.status).toBe(400);
  });

  it("trusts a link set by the developer in auth.urls without checking it", async () => {
    const { post, emailSend } = await createApp({
      authOverrides: { urls: { resetPassword: "https://accounts.example.org/reset" } },
    });

    const res = await post("/forgot-password", { email: "admin@example.com" });

    expect(res.status).toBe(200);
    expect(emailSend.mock.calls[0][0].html).toContain("https://accounts.example.org/reset?token=");
  });

  it("rejects an invite link that points at another site and creates no account", async () => {
    const { post, login, db, emailSend } = await createApp();
    const adminToken = await login("admin@example.com");

    const res = await post(
      "/invite",
      { email: "new@example.com", inviteUrl: "https://evil.example/accept" },
      adminToken,
    );

    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("INVALID_ACTION_URL");
    const found = await db.find({ collection: "users", where: { email: "new@example.com" }, limit: 1 });
    expect(found.docs).toHaveLength(0);
    expect(emailSend).not.toHaveBeenCalled();
  });
});

describe("invite: access rules apply", () => {
  it("applies the collection's create rule, so an editor cannot invite anyone", async () => {
    const { post, login, db } = await createApp({
      collectionOverrides: { access: { create: isAdmin } },
    });
    const editorToken = await login("editor@example.com");

    const res = await post(
      "/invite",
      { email: "invitee@example.com", data: { roles: ["admin"] } },
      editorToken,
    );

    expect(res.status).toBe(403);
    const found = await db.find({ collection: "users", where: { email: "invitee@example.com" }, limit: 1 });
    expect(found.docs).toHaveLength(0);
  });

  it("refuses an editor's invite into the admin collection when no create rule is declared", async () => {
    const { post, login, db } = await createApp();
    const editorToken = await login("editor@example.com");

    const res = await post("/invite", { email: "invitee@example.com" }, editorToken);

    expect(res.status).toBe(403);
    const found = await db.find({ collection: "users", where: { email: "invitee@example.com" }, limit: 1 });
    expect(found.docs).toHaveLength(0);
  });

  it("drops fields the caller may not write, so an editor cannot grant the admin role", async () => {
    const { post, login, db } = await createApp({
      collectionOverrides: { access: { create: ({ user }: any) => Boolean(user) } },
      rolesField: { access: { create: isAdmin, update: isAdmin } },
    });
    const editorToken = await login("editor@example.com");

    const res = await post(
      "/invite",
      { email: "invitee@example.com", data: { roles: ["admin"], name: "Invitee" } },
      editorToken,
    );

    expect(res.status).toBe(200);
    const found = await db.find({ collection: "users", where: { email: "invitee@example.com" }, limit: 1 });
    const created = found.docs[0] as Record<string, unknown>;
    expect(created.roles).not.toEqual(["admin"]);
    expect(created.name).toBe("Invitee");
    expect(created.status).toBe("pending");
  });

  it("lets an administrator set roles on an invite", async () => {
    const { post, login, db } = await createApp({
      collectionOverrides: { access: { create: isAdmin } },
      rolesField: { access: { create: isAdmin, update: isAdmin } },
    });
    const adminToken = await login("admin@example.com");

    const res = await post(
      "/invite",
      { email: "invitee@example.com", data: { roles: ["editor"] } },
      adminToken,
    );

    expect(res.status).toBe(200);
    const found = await db.find({ collection: "users", where: { email: "invitee@example.com" }, limit: 1 });
    expect((found.docs[0] as Record<string, unknown>).roles).toEqual(["editor"]);
  });

  it("applies the update rule when re-inviting an existing pending user", async () => {
    const { post, login, db } = await createApp({
      collectionOverrides: { access: { create: () => true, update: isAdmin } },
    });
    db.seed("users", [
      { id: "pending_1", email: "pending@example.com", password: null, roles: ["editor"], status: "pending" },
    ]);
    const editorToken = await login("editor@example.com");

    const res = await post("/invite", { email: "pending@example.com" }, editorToken);

    expect(res.status).toBe(403);
  });

  it("ignores credential and server-managed keys in the invite body", async () => {
    const { post, login, db } = await createApp();
    const adminToken = await login("admin@example.com");

    const res = await post(
      "/invite",
      {
        email: "invitee@example.com",
        password: "chosen-by-inviter",
        id: "admin_1",
        data: { loginAttempts: 0, hash: "x", salt: "y" },
      },
      adminToken,
    );

    expect(res.status).toBe(200);
    const found = await db.find({ collection: "users", where: { email: "invitee@example.com" }, limit: 1 });
    const created = found.docs[0] as Record<string, unknown>;
    expect(created.password).toBeNull();
    expect(created.id).not.toBe("admin_1");
    expect(created).not.toHaveProperty("hash");
    expect(created).not.toHaveProperty("salt");
    expect(created).not.toHaveProperty("loginAttempts");
  });
});

describe("auth collection responses never include credentials", () => {
  const forbidden = ["password", "salt", "hash", "resetPasswordToken", "loginAttempts", "lockedUntil"];

  it("strips them from create and update responses", async () => {
    const { app, login } = await createApp();
    const adminToken = await login("admin@example.com");
    const headers = {
      "content-type": "application/json",
      authorization: `Bearer ${adminToken}`,
    };

    const created = await app.request("/api/collections/users", {
      method: "POST",
      headers,
      body: JSON.stringify({ email: "made@example.com", password: "a-long-password", roles: ["editor"] }),
    });
    expect(created.status).toBe(201);
    const createdBody = await created.json();
    for (const key of forbidden) expect(createdBody, key).not.toHaveProperty(key);

    const updated = await app.request("/api/collections/users/editor_1", {
      method: "PATCH",
      headers,
      body: JSON.stringify({ name: "Renamed" }),
    });
    expect(updated.status).toBe(200);
    const updatedBody = await updated.json();
    expect(updatedBody.name).toBe("Renamed");
    for (const key of forbidden) expect(updatedBody, key).not.toHaveProperty(key);
  });
});
