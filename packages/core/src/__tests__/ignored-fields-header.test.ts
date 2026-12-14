import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { hashPassword } from "../auth/password.js";
import { defineCollection, defineConfig, defineGlobal } from "../index.js";
import { InMemoryAdapter } from "./mocks.js";

const originalEnv = { ...process.env };

beforeEach(() => {
  process.env.DYRECTED_JWT_SECRET = "dyrected-test-secret";
});

afterEach(() => {
  process.env = { ...originalEnv };
});

async function setup() {
  const db = new InMemoryAdapter();
  db.seed("__users", [
    {
      id: "u1",
      email: "editor@example.com",
      password: await hashPassword("correct-password"),
      roles: "editor",
      status: "active",
    },
  ]);
  db.seed("posts", [{ id: "p1", title: "Old", featured: false, internalNote: "keep" }]);
  db.seed("settings", [{ id: "settings", siteName: "Old", plan: "free" }]);

  const app = await createDyrectedApp(
    defineConfig({
      collections: [
        defineCollection({ slug: "__users", auth: true, access: { read: true }, fields: [] as never } as never),
        defineCollection({
          slug: "posts",
          access: { read: true, update: true },
          fields: [
            { name: "title", type: "text" },
            { name: "featured", type: "boolean", access: { update: false } },
            { name: "internalNote", type: "text", access: { update: false } },
          ] as never,
        } as never),
      ],
      globals: [
        defineGlobal({
          slug: "settings",
          access: { read: true, update: true },
          fields: [
            { name: "siteName", type: "text" },
            { name: "plan", type: "text", access: { update: false } },
          ] as never,
        } as never),
      ],
      db,
    } as never),
  );

  const login = await app.request("/api/collections/__users/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "editor@example.com", password: "correct-password" }),
  });
  const { token } = (await login.json()) as { token: string };

  const send = (method: string, path: string, body: unknown) =>
    app.request(path, {
      method,
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });

  return { send };
}

describe("x-dyrected-ignored-fields", () => {
  it("names the fields a collection PATCH was not allowed to write", async () => {
    const { send } = await setup();
    const res = await send("PATCH", "/api/collections/posts/p1", {
      title: "New",
      featured: true,
      internalNote: "changed",
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("x-dyrected-ignored-fields")?.split(",").sort()).toEqual(["featured", "internalNote"]);

    const body = (await res.json()) as Record<string, unknown>;
    expect(body.title).toBe("New");
    expect(body.featured).toBe(false);
    expect(body.internalNote).toBe("keep");
    expect(body).not.toHaveProperty("ignoredFields");
  });

  it("sends no header when every field was written", async () => {
    const { send } = await setup();
    const res = await send("PATCH", "/api/collections/posts/p1", { title: "Only title" });

    expect(res.status).toBe(200);
    expect(res.headers.get("x-dyrected-ignored-fields")).toBeNull();
  });

  it("is exposed to browsers on other origins", async () => {
    const { send } = await setup();
    const res = await send("PATCH", "/api/collections/posts/p1", { title: "x", featured: true });
    expect(res.headers.get("access-control-expose-headers")).toContain("x-dyrected-ignored-fields");
  });

  it("does the same for a global update", async () => {
    const { send } = await setup();
    const res = await send("PATCH", "/api/globals/settings", { siteName: "New", plan: "enterprise" });

    expect(res.status).toBe(200);
    expect(res.headers.get("x-dyrected-ignored-fields")).toBe("plan");
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.siteName).toBe("New");
    expect(body.plan).not.toBe("enterprise");
  });
});
