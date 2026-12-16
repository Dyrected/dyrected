import { describe, it, expect } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineCollection, defineConfig } from "../index.js";
import {
  applyTenantOnCreate,
  checkTenantOnUpdate,
  isCrossTenantUser,
  resolveTenantPolicy,
} from "../utils/multi-tenant.js";
import { signCollectionToken } from "../auth/token.js";
import { InMemoryAdapter } from "./mocks.js";

process.env.DYRECTED_JWT_SECRET = "my-test-secret-that-is-at-least-32-chars-long";

const multiTenant = {
  tenantField: "tenantId",
  userTenantField: "tenantId",
  crossTenantRoles: ["superadmin"],
};
const fields = [{ name: "title" }, { name: "tenantId" }];
const policy = resolveTenantPolicy(multiTenant, fields)!;
const alice = { sub: "u1", collection: "users", role: "editor", tenantId: "acme" } as any;
const root = { sub: "u2", collection: "users", role: "superadmin" } as any;

describe("resolveTenantPolicy", () => {
  it("returns null without config", () => {
    expect(resolveTenantPolicy(undefined, fields)).toBeNull();
  });

  it("returns null when the collection does not declare the tenant field", () => {
    expect(resolveTenantPolicy(multiTenant, [{ name: "title" }])).toBeNull();
  });

  it("defaults userTenantField to tenantField and roles to none", () => {
    const resolved = resolveTenantPolicy({ tenantField: "orgId" }, [{ name: "orgId" }])!;
    expect(resolved).toEqual({ tenantField: "orgId", userTenantField: "orgId", crossTenantRoles: [] });
  });
});

describe("isCrossTenantUser", () => {
  it("matches on role or roles", () => {
    expect(isCrossTenantUser(root, policy)).toBe(true);
    expect(isCrossTenantUser({ roles: ["superadmin"] } as any, policy)).toBe(true);
    expect(isCrossTenantUser(alice, policy)).toBe(false);
    expect(isCrossTenantUser(undefined, policy)).toBe(false);
  });
});

describe("applyTenantOnCreate", () => {
  it("stamps the user's own tenant", () => {
    const result = applyTenantOnCreate({ policy, data: { title: "a" }, user: alice });
    expect(result).toEqual({ ok: true, data: { title: "a", tenantId: "acme" } });
  });

  it("accepts a matching tenant, including a number against a string", () => {
    const result = applyTenantOnCreate({
      policy,
      data: { tenantId: 7 },
      user: { ...alice, tenantId: "7" },
    });
    expect(result.ok).toBe(true);
  });

  it("rejects a different tenant with 403 instead of overwriting it", () => {
    const result = applyTenantOnCreate({ policy, data: { tenantId: "globex" }, user: alice });
    expect(result).toMatchObject({ ok: false, status: 403 });
  });

  it("rejects a user with no tenant of their own", () => {
    const result = applyTenantOnCreate({ policy, data: {}, user: { ...alice, tenantId: undefined } });
    expect(result).toMatchObject({ ok: false, status: 403 });
  });

  it("uses the selected tenant for a cross-tenant role", () => {
    const result = applyTenantOnCreate({ policy, data: {}, user: root, selectedTenant: "globex" });
    expect(result).toEqual({ ok: true, data: { tenantId: "globex" } });
  });

  it("lets a cross-tenant role name the tenant explicitly", () => {
    const result = applyTenantOnCreate({
      policy,
      data: { tenantId: "initech" },
      user: root,
      selectedTenant: "globex",
    });
    expect(result).toEqual({ ok: true, data: { tenantId: "initech" } });
  });

  it("returns 400 for a cross-tenant role with no tenant selected", () => {
    for (const selectedTenant of [undefined]) {
      const result = applyTenantOnCreate({ policy, data: {}, user: root, selectedTenant });
      expect(result).toMatchObject({ ok: false, status: 400 });
    }
  });

  it("leaves requests with no signed-in user to the access rules", () => {
    const result = applyTenantOnCreate({ policy, data: { title: "form" }, user: undefined });
    expect(result).toEqual({ ok: true, data: { title: "form" } });
  });
});

describe("checkTenantOnUpdate", () => {
  const original = { id: "d1", tenantId: "acme" };

  it("allows updates that do not touch the tenant field", () => {
    expect(checkTenantOnUpdate({ policy, data: { title: "x" }, original, user: alice }).ok).toBe(true);
  });

  it("allows echoing the unchanged tenant", () => {
    expect(checkTenantOnUpdate({ policy, data: { tenantId: "acme" }, original, user: alice }).ok).toBe(true);
  });

  it("rejects moving a record to another tenant", () => {
    const result = checkTenantOnUpdate({ policy, data: { tenantId: "globex" }, original, user: alice });
    expect(result).toMatchObject({ ok: false, status: 403 });
  });

  it("lets a cross-tenant role move records", () => {
    expect(checkTenantOnUpdate({ policy, data: { tenantId: "globex" }, original, user: root }).ok).toBe(true);
  });
});

describe("tenant guard on the REST API", () => {
  async function setup() {
    const db = new InMemoryAdapter();
    db.seed("users", [
      { id: "u1", email: "alice@acme.test", role: "editor", tenantId: "acme" },
      { id: "u2", email: "root@test.test", role: "superadmin" },
    ]);
    db.seed("plans", []);
    db.seed("notes", [{ id: "n1", title: "mine", tenantId: "acme" }]);

    const app = await createDyrectedApp(
      defineConfig({
        db,
        admin: { multiTenant },
        collections: [
          defineCollection({
            slug: "users",
            auth: true,
            fields: [
              { name: "email", type: "email" },
              { name: "role", type: "text" },
              { name: "tenantId", type: "text" },
            ],
          }),
          defineCollection({
            slug: "notes",
            fields: [
              { name: "title", type: "text" },
              { name: "tenantId", type: "text" },
            ],
          }),
          defineCollection({ slug: "plans", fields: [{ name: "title", type: "text" }] }),
        ],
        globals: [],
      } as any),
    );

    const headersFor = async (sub: string, email: string, extra: Record<string, string> = {}) => ({
      Authorization: `Bearer ${await signCollectionToken({ sub, email, collection: "users" })}`,
      "Content-Type": "application/json",
      ...extra,
    });
    return {
      db,
      app,
      alice: await headersFor("u1", "alice@acme.test"),
      root: await headersFor("u2", "root@test.test"),
      headersFor,
      rootIn: (site: string) => headersFor("u2", "root@test.test", { "X-Tenant-Id": site }),
    };
  }

  const post = (app: any, slug: string, headers: any, body: unknown) =>
    app.request(`/api/collections/${slug}`, { method: "POST", headers, body: JSON.stringify(body) });

  it("stamps the creator's tenant", async () => {
    const t = await setup();
    const res = await post(t.app, "notes", t.alice, { title: "hello" });
    expect(res.status).toBeLessThan(300);
    expect((await res.json()).tenantId).toBe("acme");
  });

  it("rejects a create for another tenant with 403", async () => {
    const t = await setup();
    const res = await post(t.app, "notes", t.alice, { title: "x", tenantId: "globex" });
    expect(res.status).toBe(403);
  });

  it("creates into the selected tenant for a cross-tenant role", async () => {
    const t = await setup();
    const res = await post(t.app, "notes", await t.rootIn("globex"), { title: "x" });
    expect(res.status).toBeLessThan(300);
    expect((await res.json()).tenantId).toBe("globex");
  });

  it("returns 400 for a cross-tenant role with no tenant", async () => {
    const t = await setup();
    const res = await post(t.app, "notes", t.root, { title: "x" });
    expect(res.status).toBe(400);
  });

  it("never reads the tenant from the project headers", async () => {
    const t = await setup();
    for (const header of ["X-Project-Id", "X-Site-Id"]) {
      const headers = await t.headersFor("u2", "root@test.test", { [header]: "globex" });
      const res = await post(t.app, "notes", headers, { title: "x" });
      expect(res.status).toBe(400);
    }
  });

  it("rejects moving a record to another tenant on PATCH", async () => {
    const t = await setup();
    const res = await t.app.request("/api/collections/notes/n1", {
      method: "PATCH",
      headers: t.alice,
      body: JSON.stringify({ tenantId: "globex" }),
    });
    expect(res.status).toBe(403);
  });

  it("allows a normal PATCH that does not touch the tenant", async () => {
    const t = await setup();
    const res = await t.app.request("/api/collections/notes/n1", {
      method: "PATCH",
      headers: t.alice,
      body: JSON.stringify({ title: "renamed" }),
    });
    expect(res.status).toBe(200);
  });

  it("does not affect a collection without the tenant field", async () => {
    const t = await setup();
    const res = await post(t.app, "plans", t.alice, { title: "Pro" });
    expect(res.status).toBeLessThan(300);
    expect(await res.json()).not.toHaveProperty("tenantId");
  });
});
