import { afterEach, describe, expect, it } from "vitest";
import { SqliteAdapter } from "./index.js";

const collection = {
  slug: "users",
  fields: [
    { name: "__preferences", type: "json", promoted: true },
    { name: "nickname", type: "text", promoted: true },
  ],
};

describe("promoted columns", () => {
  let db: SqliteAdapter | undefined;

  async function setup() {
    db = new SqliteAdapter({ filename: ":memory:" });
    await db.sync([collection]);
    return db;
  }

  afterEach(() => {
    db = undefined;
  });

  it("saves and reads back a value that is an object or a list", async () => {
    const adapter = await setup();
    await adapter.create({ collection: "users", data: { id: "u1", __preferences: { a: 1 } } });
    expect((await adapter.findOne({ collection: "users", id: "u1" }))?.__preferences).toEqual({ a: 1 });

    await adapter.update({ collection: "users", id: "u1", data: { __preferences: { sort: [{ id: "name", desc: true }] } } });
    const expected = { sort: [{ id: "name", desc: true }] };
    expect((await adapter.findOne({ collection: "users", id: "u1" }))?.__preferences).toEqual(expected);
    expect((await adapter.find({ collection: "users" })).docs[0].__preferences).toEqual(expected);
  });

  it("does not bring back the old value once a column is cleared", async () => {
    const adapter = await setup();
    await adapter.create({ collection: "users", data: { id: "u1", nickname: "Ada", __preferences: { a: 1 } } });
    await adapter.update({ collection: "users", id: "u1", data: { nickname: null, __preferences: null } });

    const doc = await adapter.findOne({ collection: "users", id: "u1" });
    expect(doc?.nickname).toBeNull();
    expect(doc?.__preferences).toBeNull();
  });
});
