import { beforeAll, describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineConfig } from "../index.js";
import { signCollectionToken } from "../auth/token.js";
import { InMemoryAdapter } from "./mocks.js";

describe("who can reach the AI routes", () => {
  beforeAll(() => {
    process.env.DYRECTED_JWT_SECRET = "test-jwt-secret-for-ai-route-access";
  });

  async function createApp() {
    const db = new InMemoryAdapter();
    db.seed("users", [
      { id: "ada", email: "ada@example.com" },
      { id: "bo", email: "bo@example.com" },
    ]);
    db.seed("customers", [{ id: "ada", email: "x@example.com" }]);
    db.seed("_dyrected_ai_threads", [
      { id: "ada-thread", projectId: "default", userId: "ada", title: "Ada's plans" },
      { id: "elsewhere", projectId: "other-project", userId: "ada", title: "Another project" },
    ]);
    const app = await createDyrectedApp(
      defineConfig({ db, collections: [{ slug: "users", auth: true, fields: [] }, { slug: "customers", auth: true, fields: [] }], globals: [], adminAuth: { collectionSlug: "users" } }),
    );
    const tokenFor = (id: string) => signCollectionToken({ sub: id, email: `${id}@example.com`, collection: "users" });
    const request = async (method: string, path: string, as?: string, body?: unknown, token?: string) =>
      app.request(`http://localhost/api/ai/${path}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(as || token ? { Authorization: `Bearer ${token ?? (await tokenFor(as!))}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const titles = async (as: string) =>
      ((await (await request("GET", "threads", as)).json()) as { threads: { title: string }[] }).threads.map((t) => t.title);
    const exists = async (id: string) => Boolean(await db.findOne({ collection: "_dyrected_ai_threads", id }));
    return { db, request, titles, exists };
  }

  it.each([
    ["GET", "threads"],
    ["POST", "threads"],
    ["DELETE", "threads"],
    ["GET", "threads/ada-thread"],
    ["DELETE", "threads/ada-thread"],
    ["POST", "threads/ada-thread/messages"],
    ["POST", "chat"],
    ["POST", "rag/search"],
    ["POST", "rag/reindex"],
    ["GET", "actions/act_1"],
    ["POST", "actions/act_1/execute"],
    ["POST", "actions/act_1/reject"],
  ])("refuses %s /api/ai/%s when signed out", async (method, path) => {
    const { request, exists } = await createApp();

    const response = await request(method, path, undefined, method === "POST" ? { content: "hi", query: "hi" } : undefined);

    expect(response.status).toBe(401);
    expect(await exists("ada-thread")).toBe(true);
  });

  it("lists only your own threads, in this project", async () => {
    const { titles } = await createApp();

    expect(await titles("ada")).toEqual(["Ada's plans"]);
    expect(await titles("bo")).toEqual([]);
  });

  it.each([
    ["bo", "ada-thread"],
    ["ada", "elsewhere"],
  ])("does not let %s reach the thread %s", async (who, id) => {
    const { request, exists } = await createApp();

    expect((await request("GET", `threads/${id}`, who)).status).toBe(404);
    expect((await request("POST", `threads/${id}/messages`, who, { content: "hi" })).status).toBe(404);
    expect((await request("POST", "chat", who, { content: "hi", threadId: id })).status).toBe(404);
    expect((await request("DELETE", `threads/${id}`, who)).status).toBe(404);
    expect(await exists(id)).toBe(true);
  });

  it.each([
    ["GET", "threads"],
    ["GET", "threads/ada-thread"],
    ["DELETE", "threads/ada-thread"],
    ["POST", "chat"],
    ["POST", "rag/reindex"],
    ["POST", "actions/act_1/reject"],
  ])("refuses %s /api/ai/%s to a signed-in user outside the admin collection", async (method, path) => {
    const { request } = await createApp();
    const token = await signCollectionToken({ sub: "ada", email: "x@example.com", collection: "customers" });

    const body = method === "POST" ? { content: "hi" } : undefined;
    expect((await request(method, path, undefined, body, token)).status).toBe(403);
  });

  it("does not sign in a token that names no user, such as a preview token", async () => {
    const { request } = await createApp();
    const token = await signCollectionToken({ slug: "posts" } as never);

    expect((await request("GET", "threads", undefined, undefined, token)).status).toBe(401);
  });

  it("deletes every message of a long thread", async () => {
    const { db, request } = await createApp();
    db.seed("_dyrected_ai_messages", Array.from({ length: 150 }, (_, i) => ({ id: `m${i}`, threadId: "ada-thread" })));

    await request("DELETE", "threads/ada-thread", "ada");

    expect((await db.find({ collection: "_dyrected_ai_messages" })).total).toBe(0);
  });

  it("lets you read and delete your own thread, and clearing leaves other people's", async () => {
    const { request, exists } = await createApp();

    expect((await request("GET", "threads/ada-thread", "ada")).status).toBe(200);
    expect((await request("DELETE", "threads", "bo")).status).toBe(200);
    expect(await exists("ada-thread")).toBe(true);
    expect((await request("DELETE", "threads/ada-thread", "ada")).status).toBe(200);
    expect(await exists("ada-thread")).toBe(false);
  });
});

describe("AI routes on a project that brings its own admin collection", () => {
  it("lets its admins in and keeps the host's other users out", async () => {
    process.env.DYRECTED_JWT_SECRET = "test-jwt-secret-for-ai-route-access";
    const db = new InMemoryAdapter();
    db.seed("admins", [{ id: "root", email: "root@example.com" }]);
    db.seed("users", [{ id: "cus", email: "cus@example.com" }]);
    const app = await createDyrectedApp(
      defineConfig({
        db,
        collections: [{ slug: "users", auth: true, fields: [] }],
        globals: [],
        onSchemaFetch: async () => ({ collections: [{ slug: "admins", auth: true, fields: [] }], globals: [], adminAuth: { collectionSlug: "admins" } }),
      }),
    );
    const list = async (sub: string, collection: string) =>
      (
        await app.request("http://localhost/api/ai/threads", {
          headers: { "X-Site-Id": "site-1", Authorization: `Bearer ${await signCollectionToken({ sub, email: `${sub}@example.com`, collection })}` },
        })
      ).status;

    expect(await list("root", "admins")).toBe(200);
    expect(await list("cus", "users")).toBe(403);
  });
});
