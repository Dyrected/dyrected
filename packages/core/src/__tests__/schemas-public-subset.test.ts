import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { hashPassword } from "../auth/password.js";
import { defineCollection, defineConfig } from "../index.js";
import { InMemoryAdapter } from "./mocks.js";

const originalEnv = { ...process.env };

beforeEach(() => {
  process.env.DYRECTED_JWT_SECRET = "dyrected-test-secret";
});

afterEach(() => {
  process.env = { ...originalEnv };
});

async function setup(extra: Record<string, unknown> = {}) {
  const db = new InMemoryAdapter();
  db.seed("__users", [
    {
      id: "u1",
      email: "member@example.com",
      password: await hashPassword("correct-password"),
      roles: "member",
      status: "active",
    },
  ]);

  const app = await createDyrectedApp(
    defineConfig({
      admin: {
        branding: { appName: "Acme CMS", primaryColor: "blue" },
        strings: { signInTitle: "Welcome back" } as never,
        navigation: [{ label: "Internal", items: [] }] as never,
      },
      collections: [
        defineCollection({ slug: "__users", auth: true, access: { read: true }, fields: [] as never } as never),
        defineCollection({
          slug: "orders",
          access: { read: false } as never,
          fields: [{ name: "internalNote", type: "text" }] as never,
        } as never),
      ],
      globals: [],
      db,
      ...extra,
    } as never),
  );

  const signIn = async () => {
    const res = await app.request("/api/collections/__users/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "member@example.com", password: "correct-password" }),
    });
    return ((await res.json()) as { token: string }).token;
  };

  return { app, signIn };
}

describe("GET /api/schemas for signed-out callers", () => {
  it("returns only what the sign-in screens need", async () => {
    const { app } = await setup();
    const body = await (await app.request("/api/schemas")).json();

    expect(body.partial).toBe(true);
    expect(body.admin.branding).toMatchObject({ appName: "Acme CMS" });
    expect(body.admin.strings).toEqual({ signInTitle: "Welcome back" });
    expect(body.adminAuth.collectionSlug).toBe("__users");
    expect(body.collections.map((c: { slug: string }) => c.slug)).toEqual(["__users"]);
    expect(body.collections[0].auth).toBe(true);
    expect(body.globals).toEqual([]);
  });

  it("does not leak collections, fields, access rules or admin navigation", async () => {
    const { app } = await setup();
    const text = await (await app.request("/api/schemas")).text();

    expect(text).not.toContain("orders");
    expect(text).not.toContain("internalNote");
    expect(text).not.toContain('"access"');
    expect(text).not.toContain("Internal");
    expect(text).not.toContain("configDiagnostics");
  });

  it("treats an invalid or expired token the same as signed out", async () => {
    const { app } = await setup();
    const body = await (
      await app.request("/api/schemas", { headers: { authorization: "Bearer not-a-real-token" } })
    ).json();
    expect(body.partial).toBe(true);
  });
});

describe("GET /api/schemas for signed-in users", () => {
  it("returns the full schema", async () => {
    const { app, signIn } = await setup();
    const body = await (
      await app.request("/api/schemas", { headers: { authorization: `Bearer ${await signIn()}` } })
    ).json();

    expect(body.partial).toBeUndefined();
    expect(body.collections.map((c: { slug: string }) => c.slug)).toEqual(expect.arrayContaining(["__users", "orders"]));
    expect(body.collections.find((c: { slug: string }) => c.slug === "orders").fields[0].name).toBe("internalNote");
  });
});

describe("exposeSchemaPublicly", () => {
  it("restores the full public schema when switched on", async () => {
    const { app } = await setup({ exposeSchemaPublicly: true });
    const body = await (await app.request("/api/schemas")).json();

    expect(body.partial).toBeUndefined();
    expect(body.collections.map((c: { slug: string }) => c.slug)).toEqual(expect.arrayContaining(["__users", "orders"]));
  });
});
