import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDyrectedApp } from "../../core/dist/server.js";
import { SqliteAdapter } from "./index";

/** A request controls the keys of an update and of a filter. Neither may add to the query. */
describe("SQL injection through field names", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "dyrected-sqlite-"));
  const db = new SqliteAdapter({ filename: path.join(folder, "test.db") });
  const secret = "only-the-server-may-read-this";
  const stolen = "x', (SELECT json_extract(data, '$.secret') FROM collection_vault LIMIT 1), '$.y";
  let id: string;

  beforeAll(async () => {
    await db.create({ collection: "vault", data: { secret } });
    id = (await db.create({ collection: "posts", data: { title: "hello", views: 0 } }))!.id;
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it.each([
    ["a plain value", "changed"],
    ["an increment", { increment: 1 }],
    ["an object", { a: 1 }],
  ])("refuses a crafted key with %s", async (_label, value) => {
    await expect(db.update({ collection: "posts", id, data: { [stolen]: value } })).rejects.toThrow("is not a field name");
    expect(JSON.stringify(await db.findOne({ collection: "posts", id }))).not.toContain(secret);
  });

  it("refuses a crafted filter field", async () => {
    const field = "x') IS NULL OR (SELECT json_extract(data, '$.secret') FROM collection_vault) LIKE 'only%' --";
    await expect(db.find({ collection: "posts", where: { [field]: { equals: 1 } } })).rejects.toThrow("is not a field name");
  });

  it("refuses a crafted aggregate field", async () => {
    const field = "x') FROM collection_vault --";
    await expect(db.aggregate({ collection: "posts", aggregates: { n: { countDistinct: field } } })).rejects.toThrow("is not a field name");
  });

  it("still updates and filters ordinary fields", async () => {
    await db.update({ collection: "posts", id, data: { title: "new", views: { increment: 2 }, "meta.note": "kept" } });
    const found = await db.find({ collection: "posts", where: { title: { equals: "new" }, views: { greater_than: 1 } } });
    expect(found.docs).toHaveLength(1);
  });

  it("does not hand out password hashes or write past field access through the API", async () => {
    const open = { read: () => true, create: () => true, update: () => true };
    const app = await createDyrectedApp({
      collections: [
        {
          slug: "members",
          auth: true,
          access: open,
          fields: [{ name: "profile", type: "object", fields: [{ name: "role", type: "text", access: { update: () => false } }] }],
        },
      ],
      globals: [],
      db,
    } as never);
    const member = await db.create({ collection: "members", data: { email: "a@b.test", password: "hash-to-keep", profile: { role: "reader" } } });

    const aggregate = await app.request("/api/collections/members/aggregate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ x: { distinct: "password" } }),
    });
    expect(aggregate.status).toBe(400);
    expect(await aggregate.text()).not.toContain("hash-to-keep");

    const patch = await app.request(`/api/collections/members/${member!.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ "profile.role": "admin" }),
    });
    expect(patch.status).toBe(400);
  });
});
