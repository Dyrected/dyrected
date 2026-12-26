import { describe, expect, it, vi } from "vitest";
import { createDyrectedApp } from "../app.js";

const empty = () =>
  ({
    find: vi.fn(async () => ({ docs: [], total: 0, limit: 10, page: 1, totalPages: 0, hasNextPage: false, hasPrevPage: false })),
    findOne: vi.fn(async () => null),
    getGlobal: vi.fn(async () => null),
    updateGlobal: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  }) as any;

describe("reading with ?seed=false", () => {
  it("returns what is stored without filling anything from initialData", async () => {
    const db = empty();
    const app = await createDyrectedApp({
      db,
      collections: [
        { slug: "posts", access: { read: true }, fields: [{ name: "title", type: "text" }], initialData: [{ title: "Hello" }] },
        { slug: "pages", access: { read: true }, initialDataKey: "slug", fields: [{ name: "slug", type: "text" }], initialData: [{ slug: "about" }] },
      ],
      globals: [{ slug: "home", access: { read: true }, fields: [{ name: "headline", type: "text" }], initialData: { headline: "Fresh" } }],
    });

    for (const path of ["/api/collections/posts?seed=false", "/api/collections/pages?seed=false", "/api/globals/home?seed=false"]) {
      expect((await app.request(path)).status).toBe(200);
    }
    expect(db.create).not.toHaveBeenCalled();
    expect(db.updateGlobal).not.toHaveBeenCalled();
  });
});
