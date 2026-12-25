import { beforeAll, describe, it, expect } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineConfig } from "../index.js";
import { signCollectionToken } from "../auth/token.js";
import { InMemoryAdapter } from "./mocks.js";
import type { CollectionConfig } from "../types/index.js";

/** Account routes for auth collections loaded per request (`onSchemaFetch`), as on a multi-tenant host. */
describe("auth routes on dynamic collections", () => {
  beforeAll(() => {
    process.env.DYRECTED_JWT_SECRET = "test-jwt-secret-for-dynamic-auth-routes";
  });

  const members: CollectionConfig = {
    slug: "members",
    auth: true,
    access: { create: "user != null && user.roles != null && 'admin' in user.roles" },
    fields: [
      { name: "name", type: "text" },
      { name: "plan", type: "text" },
      { name: "status", type: "text" },
      { name: "roles", type: "json" },
      { name: "tenantId", type: "text" },
      { name: "nickname", type: "text", access: { update: "user.sub == id" } },
      { name: "purpose", type: "text" },
    ],
  };
  const customers: CollectionConfig = { slug: "customers", auth: true, fields: [{ name: "roles", type: "json" }] };

  async function createApp() {
    const db = new InMemoryAdapter();
    db.seed("members", [{ id: "admin-1", email: "owner@example.com", roles: ["admin"], status: "active", purpose: "fundraising" }]);
    db.seed("customers", [{ id: "customer-1", email: "c@example.com", roles: ["owner"] }]);
    const app = await createDyrectedApp(
      defineConfig({ db, collections: [], globals: [], onSchemaFetch: async () => ({ collections: [members, customers], globals: [] }) }),
    );
    const request = (path: string, body?: unknown, token?: string) =>
      app.request(`http://localhost/api/collections/members/${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          "X-Site-Id": "site-1",
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const admin = await signCollectionToken({ sub: "admin-1", email: "owner@example.com", collection: "members" });
    const invite = async (email: string, data: Record<string, unknown> = {}) => {
      const response = await request("invite", { email, sendEmail: false, ...data }, admin);
      expect(response.status).toBe(200);
      return ((await response.json()) as { token: string }).token;
    };
    const user = async (email: string) => (await db.find({ collection: "members", where: { email } })).docs[0] as any;
    return { db, request, admin, invite, user };
  }

  it("invites, verifies the link and accepts", async () => {
    const { request, invite, user } = await createApp();
    const token = await invite("new@example.com", { name: "New" });

    expect(await (await request(`tokens/verify?token=${token}`)).json()).toMatchObject({ valid: true });
    const accepted = await request("accept-invite", { token, password: "a-long-password" });

    expect(accepted.status).toBe(201);
    expect(await user("new@example.com")).toMatchObject({ name: "New", status: "active" });
    expect((await request("login", { email: "new@example.com", password: "a-long-password" })).status).toBe(200);
  });

  it("refuses an invite from someone signed out", async () => {
    const { request } = await createApp();

    expect((await request("invite", { email: "x@example.com" })).status).toBe(401);
  });

  it("does not treat an invite link as a signed-in user", async () => {
    const { request, invite } = await createApp();
    const token = await invite("new@example.com");

    expect((await request("invite", { email: "friend@example.com" }, token)).status).toBe(401);
  });

  it("lets an invitee fill in details, but not raise their own access", async () => {
    const { request, invite, user } = await createApp();
    const token = await invite("new@example.com", { plan: "free" });

    await request("accept-invite", {
      token,
      password: "a-long-password",
      name: "Chosen",
      roles: ["admin"],
      role: "admin",
      plan: "enterprise",
      email: "owner@example.com",
      invitedAt: 0,
    });

    const saved = await user("new@example.com");
    expect(saved).toMatchObject({ name: "Chosen", plan: "free" });
    expect(saved.roles).toBeUndefined();
    expect(saved.role).toBeUndefined();
  });

  it("changes a password, only for the signed-in owner or an admin", async () => {
    const { request, invite } = await createApp();
    const token = await invite("new@example.com");
    const session = (await (await request("accept-invite", { token, password: "a-long-password" })).json()) as any;
    const change = { oldPassword: "a-long-password", newPassword: "another-password", confirmPassword: "another-password" };

    expect((await request(`${session.user.id}/change-password`, change)).status).toBe(401);
    expect((await request("admin-1/change-password", change, session.token)).status).toBe(403);
    expect((await request(`${session.user.id}/change-password`, change, session.token)).status).toBe(200);
    expect((await request("login", { email: "new@example.com", password: "another-password" })).status).toBe(200);
  });

  it("ignores membership and undeclared keys, and lets field rules see the invitee", async () => {
    const { request, invite, user } = await createApp();
    const token = await invite("new@example.com");

    await request("accept-invite", {
      token,
      password: "a-long-password",
      nickname: "Nick",
      tenantId: "other-tenant",
      allowedSites: ["other-project"],
      siteId: "other-project",
      isOwner: true,
    });

    const saved = await user("new@example.com");
    expect(saved.nickname).toBe("Nick");
    expect(saved.allowedSites).toBeUndefined();
    expect(saved.siteId).toBeUndefined();
    expect(saved.isOwner).toBeUndefined();
  });

  it("refuses a withdrawn invitation", async () => {
    const { db, request, invite, user } = await createApp();
    const token = await invite("new@example.com");
    await db.delete({ collection: "members", id: (await user("new@example.com")).id });

    expect((await request("accept-invite", { token, password: "a-long-password" })).status).toBe(404);
    expect(await user("new@example.com")).toBeUndefined();
  });

  it("does not let an invite link write content", async () => {
    const { db, request, invite } = await createApp();
    const token = await invite("new@example.com");
    const before = (await db.find({ collection: "members" })).total;

    const response = await request("", { email: "sneaky@example.com", password: "a-long-password", roles: ["admin"] }, token);

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect((await db.find({ collection: "members" })).total).toBe(before);
  });

  it("does not let another collection's admin set a member's password", async () => {
    const { request } = await createApp();
    const outsider = await signCollectionToken({ sub: "customer-1", email: "c@example.com", collection: "customers" });

    const change = { newPassword: "another-password", confirmPassword: "another-password" };
    expect((await request("admin-1/change-password", change, outsider)).status).toBe(403);
  });

  it("accepts a reset link it issued", async () => {
    const { request, admin } = await createApp();
    const link = await request("forgot-password", { email: "owner@example.com", sendEmail: false }, admin);
    const { token } = (await link.json()) as { token: string };

    expect(await (await request(`tokens/verify?token=${token}`)).json()).toMatchObject({ valid: true });
  });

  it("does not hand another collection's owner a reset token or a member's password", async () => {
    const { request } = await createApp();
    const outsider = await signCollectionToken({ sub: "customer-1", email: "c@example.com", collection: "customers" });
    const unknown = await signCollectionToken({ sub: "customer-1", email: "c@example.com", collection: "another-project" });

    const reset = await request("forgot-password", { email: "owner@example.com", sendEmail: false }, outsider);
    expect(reset.status).toBe(403);
    const change = { newPassword: "another-password", confirmPassword: "another-password" };
    expect((await request("admin-1/change-password", change, unknown)).status).not.toBe(200);
  });

  it("refuses a short password on accept", async () => {
    const { request, invite } = await createApp();
    const token = await invite("new@example.com");

    expect((await request("accept-invite", { token, password: "a" })).status).toBe(400);
  });

  it("does not open first-user setup", async () => {
    const { request } = await createApp();

    expect((await request("first-user", { email: "x@example.com", password: "a-long-password" })).status).toBe(404);
  });
});
