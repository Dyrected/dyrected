import { describe, it, expect } from "vitest";
import { createDyrectedApp } from "../app.js";
import { signCollectionToken } from "../auth/token.js";
import { InMemoryAdapter } from "./mocks.js";

process.env.DYRECTED_JWT_SECRET = "my-test-secret-that-is-at-least-32-chars-long";

async function setup(access?: Record<string, unknown>) {
  const db = new InMemoryAdapter();
  const app = await createDyrectedApp({
    collections: [
      { slug: "__admins", auth: true, fields: [{ name: "name", type: "text" }], ...(access ? { access } : {}) },
      { slug: "customers", auth: true, fields: [] },
    ],
    globals: [],
    db,
  });

  async function signIn(id: string, collection: string, roles: string[]) {
    await db.create({ collection, data: { id, email: `${id}@acme.test`, roles } });
    return signCollectionToken({ sub: id, email: `${id}@acme.test`, collection });
  }

  function send(method: string, path: string, token?: string, body?: Record<string, unknown>) {
    return app.request(path, {
      method,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }

  const boss = await signIn("boss", "__admins", ["admin"]);
  const eve = await signIn("eve", "__admins", ["editor"]);
  const shopper = await signIn("shopper", "customers", ["owner"]);
  return { db, send, boss, eve, shopper };
}

const base = "/api/collections/__admins";
const newAdmin = { email: "new@acme.test", password: "password123", roles: ["admin"] };

describe("admin collection without access rules", () => {
  it("refuses anonymous callers and users of other collections", async () => {
    const { send, shopper, db } = await setup();
    for (const token of [undefined, shopper]) {
      expect((await send("GET", base, token)).status).toBe(403);
      expect((await send("GET", `${base}/boss`, token)).status).toBe(403);
      expect((await send("POST", base, token, newAdmin)).status).toBe(403);
      expect((await send("PATCH", `${base}/boss`, token, { name: "x" })).status).toBe(403);
      expect((await send("DELETE", `${base}/boss`, token)).status).toBe(403);
    }
    expect((await db.find({ collection: "__admins" })).total).toBe(2);
  });

  it("lets a non-admin read and update only their own record", async () => {
    const { send, eve, db } = await setup();
    const list = await (await send("GET", base, eve)).json();
    expect(list.docs.map((doc: any) => doc.id)).toEqual(["eve"]);
    expect((await send("PATCH", `${base}/eve`, eve, { name: "Eve" })).status).toBe(200);
    expect((await send("GET", `${base}/boss`, eve)).status).toBe(403);
    expect((await send("PATCH", `${base}/boss`, eve, { name: "x" })).status).toBe(403);
    expect((await send("POST", base, eve, newAdmin)).status).toBe(403);
    expect((await send("DELETE", `${base}/eve`, eve)).status).toBe(403);

    await send("PATCH", `${base}/eve`, eve, { roles: ["admin"] });
    expect((await db.findOne({ collection: "__admins", id: "eve" }))?.roles).toEqual(["editor"]);
  });

  it("gives administrators full access", async () => {
    const { send, boss } = await setup();
    expect((await send("GET", base, boss)).status).toBe(200);
    expect((await send("POST", base, boss, newAdmin)).status).toBe(201);
    expect((await send("PATCH", `${base}/eve`, boss, { name: "x" })).status).toBe(200);
    expect((await send("DELETE", `${base}/eve`, boss)).status).toBe(200);
  });

  it("keeps a declared rule and locks only the operations left undeclared", async () => {
    const { send } = await setup({ read: true });
    expect((await send("GET", base)).status).toBe(200);
    expect((await send("POST", base, undefined, newAdmin)).status).toBe(403);
  });

  it("leaves other auth collections as declared", async () => {
    const { send } = await setup();
    expect((await send("GET", "/api/collections/customers")).status).toBe(200);
  });

  it("tells the admin UI that users may edit their own record", async () => {
    const { send, eve, boss } = await setup();
    const updateRule = async (token: string) => {
      const schema = await (await send("GET", "/api/schemas", token)).json();
      return schema.collections.find((col: any) => col.slug === "__admins").access;
    };
    expect(await updateRule(eve)).toMatchObject({ read: false, create: false, update: expect.stringContaining("user.id") });
    expect(await updateRule(boss)).toMatchObject({ read: true, create: true, update: true });
  });
});
