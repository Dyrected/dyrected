import { describe, expect, it } from "vitest";
import { InMemoryAdapter } from "./mocks.js";
import { createDyrectedApp } from "../app.js";
import { signCollectionToken } from "../auth/token.js";
import { defineCollection, defineConfig } from "../index.js";
import { TRASH_COLLECTION_CONFIG } from "../trash.js";

const Users = defineCollection({ slug: "users", auth: true, fields: [{ name: "name", type: "text" }] });
const Pages = defineCollection({ slug: "pages", fields: [{ name: "title", type: "text" }] });

async function setup() {
  process.env.DYRECTED_JWT_SECRET = "test-secret";
  const db = new InMemoryAdapter();
  const config = defineConfig({ collections: [Users, Pages, TRASH_COLLECTION_CONFIG], globals: [], db });
  const app = await createDyrectedApp(config);
  await db.create({ collection: "users", data: { id: "user-1", email: "ada@test.com", name: "Ada Owner" } });
  await db.create({
    collection: "__trash",
    data: { id: "pages:p1", collection: "pages", docId: "p1", title: "Old menu", deletedAt: 1, purgeAt: null, deletedBy: "user-1", snapshot: {} },
  });
  const token = await signCollectionToken({ sub: "user-1", email: "ada@test.com", collection: "users" });
  const get = async (path: string) =>
    (await app.request(path, { headers: { Authorization: `Bearer ${token}` } })).json() as Promise<any>;
  return { get };
}

describe("who deleted something", () => {
  it.each(["/api/trash", "/api/collections/pages/trash"])("is named by %s", async (path) => {
    const { get } = await setup();

    const result = await get(path);

    expect(result.docs[0]).toMatchObject({ deletedBy: "user-1", deletedByName: "Ada Owner" });
  });

  it("is named on a single entry", async () => {
    const { get } = await setup();

    expect(await get("/api/collections/pages/trash/pages:p1")).toMatchObject({ deletedByName: "Ada Owner" });
  });
});
