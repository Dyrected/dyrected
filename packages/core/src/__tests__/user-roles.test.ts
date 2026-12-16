import { describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { hashPassword } from "../auth/password.js";
import { defineCollection, defineConfig } from "../index.js";
import { resolveUserRoles } from "../utils/user-roles.js";
import { InMemoryAdapter } from "./mocks.js";

describe("resolveUserRoles", () => {
  it("reads a roles array", () => {
    expect(resolveUserRoles({ roles: ["admin", "editor"] })).toEqual(["admin", "editor"]);
  });

  it("reads a single string stored by a select field named roles", () => {
    expect(resolveUserRoles({ roles: "editor" })).toEqual(["editor"]);
  });

  it("falls back to a singular role", () => {
    expect(resolveUserRoles({ role: "admin" })).toEqual(["admin"]);
  });

  it("prefers roles over role", () => {
    expect(resolveUserRoles({ roles: ["editor"], role: "admin" })).toEqual(["editor"]);
  });

  it("returns an empty list for missing, empty or non-string values", () => {
    expect(resolveUserRoles({})).toEqual([]);
    expect(resolveUserRoles({ roles: "" })).toEqual([]);
    expect(resolveUserRoles({ roles: [] })).toEqual([]);
    expect(resolveUserRoles({ roles: [1, null, "admin"] as unknown[] })).toEqual(["admin"]);
  });
});

describe("access rules see a single-string roles value", () => {
  it("lets an account whose roles field holds the string 'admin' pass a role rule", async () => {
    process.env.DYRECTED_JWT_SECRET = "dyrected-test-secret";
    const db = new InMemoryAdapter();
    const password = await hashPassword("correct-password");
    db.seed("users", [
      { id: "a1", email: "admin@example.com", password, roles: "admin", status: "active" },
      { id: "e1", email: "editor@example.com", password, roles: "editor", status: "active" },
    ]);
    const app = await createDyrectedApp(
      defineConfig({
        collections: [
          defineCollection({
            slug: "users",
            auth: true,
            access: { read: "'admin' in user.roles" },
            fields: [{ name: "name", type: "text" }] as any,
          } as any),
        ],
        globals: [],
        db,
      } as any),
    );

    const token = async (email: string) =>
      (
        await (
          await app.request("/api/collections/users/login", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email, password: "correct-password" }),
          })
        ).json()
      ).token as string;
    const get = (path: string, bearer: string) =>
      app.request(path, { headers: { authorization: `Bearer ${bearer}` } });

    const adminToken = await token("admin@example.com");
    const me = await (await get("/api/collections/users/me", adminToken)).json();
    expect(me.roles).toEqual(["admin"]);
    expect((await get("/api/collections/users", adminToken)).status).toBe(200);
    expect((await get("/api/collections/users", await token("editor@example.com"))).status).toBe(403);
  });
});
