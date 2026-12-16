import { describe, it, expect, vi } from "vitest";
import { createDyrectedApp } from "../app.js";
import { signCollectionToken } from "../auth/token.js";
import { InMemoryAdapter } from "./mocks.js";

process.env.DYRECTED_JWT_SECRET = "my-test-secret-that-is-at-least-32-chars-long";

const member = { id: "m1", email: "boss@acme.test" };

async function setup(access?: Record<string, unknown>) {
  const members = {
    list: vi.fn(async () => ({ docs: [member], totalDocs: 1 })),
    get: vi.fn(async () => member),
    create: vi.fn(async () => member),
    update: vi.fn(async () => member),
    delete: vi.fn(async () => undefined),
  };
  const db = new InMemoryAdapter();
  const app = await createDyrectedApp({
    collections: [
      { slug: "__admins", auth: true, fields: [], ...(access ? { access } : {}) },
      { slug: "customers", auth: true, fields: [] },
    ],
    globals: [],
    db,
    adminAuth: { collectionSlug: "__admins", providers: [{ id: "x", type: "custom", members }] },
  });

  async function signIn(collection: string, roles: string[]) {
    const id = `${collection}-${roles[0]}`;
    await db.create({ collection, data: { id, email: `${id}@acme.test`, roles } });
    return signCollectionToken({ sub: id, email: `${id}@acme.test`, collection });
  }

  return { app, members, signIn };
}

const operations = [
  { name: "list", path: "/api/collections/__admins", method: "GET", ok: 200 },
  { name: "get", path: "/api/collections/__admins/m1", method: "GET", ok: 200 },
  { name: "create", path: "/api/collections/__admins", method: "POST", ok: 201 },
  { name: "update", path: "/api/collections/__admins/m1", method: "PATCH", ok: 200 },
  { name: "delete", path: "/api/collections/__admins/m1", method: "DELETE", ok: 200 },
] as const;

function send(app: Awaited<ReturnType<typeof setup>>["app"], op: (typeof operations)[number], token?: string) {
  const hasBody = op.method === "POST" || op.method === "PATCH";
  return app.request(op.path, {
    method: op.method,
    headers: {
      ...(hasBody ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(hasBody ? { body: JSON.stringify({ email: "new@acme.test" }) } : {}),
  });
}

describe("members held by an external identity provider", () => {
  it.each(operations)("$name: refuses an anonymous caller without asking the provider", async (op) => {
    const { app, members } = await setup();
    expect((await send(app, op)).status).toBe(401);
    expect(members[op.name]).not.toHaveBeenCalled();
  });

  it.each(operations)("$name: refuses signed-in users who do not administer the collection", async (op) => {
    const { app, members, signIn } = await setup();
    expect((await send(app, op, await signIn("__admins", ["editor"]))).status).toBe(403);
    expect((await send(app, op, await signIn("customers", ["owner"]))).status).toBe(403);
    expect(members[op.name]).not.toHaveBeenCalled();
  });

  it.each(operations)("$name: lets an administrator through", async (op) => {
    const { app, members, signIn } = await setup();
    expect((await send(app, op, await signIn("__admins", ["admin"]))).status).toBe(op.ok);
    expect(members[op.name]).toHaveBeenCalledOnce();
  });

  it("follows a declared access rule in place of the administrator default", async () => {
    const { app, signIn } = await setup({ read: ({ user }: any) => user?.roles?.includes("editor") });
    const [list] = operations;
    expect((await send(app, list, await signIn("__admins", ["editor"]))).status).toBe(200);
    expect((await send(app, list, await signIn("__admins", ["admin"]))).status).toBe(403);
  });

  it("refuses to list under a rule that only returns a query constraint", async () => {
    const { app, members, signIn } = await setup({ read: () => ({ tenantId: { equals: "a" } }) });
    expect((await send(app, operations[0], await signIn("__admins", ["admin"]))).status).toBe(403);
    expect(members.list).not.toHaveBeenCalled();
  });
});
