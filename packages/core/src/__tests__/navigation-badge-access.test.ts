import { describe, it, expect, beforeEach } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineConfig, defineCollection, defineWorkspace } from "../index.js";
import { InMemoryAdapter } from "./mocks.js";
import { signCollectionToken } from "../auth/token.js";
import { matchesWhere } from "../utils/where-match.js";

/** Badge counts must never say more than the caller could learn from the collection's own API. */
describe("navigation badge access", () => {
  process.env.DYRECTED_JWT_SECRET = "my-test-secret-that-is-at-least-32-chars-long";

  class CountingAdapter extends InMemoryAdapter {
    async aggregate({ collection, aggregates }: any): Promise<any> {
      const { docs } = await this.find({ collection, limit: 1000 } as any);
      return Object.fromEntries(
        Object.entries<any>(aggregates).map(([name, operation]) => [
          name,
          docs.filter((doc: any) => !operation.where || matchesWhere(doc, operation.where)).length,
        ]),
      );
    }
  }

  const collections = [
    defineCollection({
      slug: "users",
      auth: true,
      fields: [
        { name: "email", type: "email" },
        { name: "roles", type: "json" },
      ],
    }),
    defineCollection({ slug: "secrets", access: { read: false }, fields: [{ name: "code", type: "text" }] }),
    defineCollection({
      slug: "tasks",
      access: { read: ({ user }: { user: any }) => (user ? { owner: { equals: user.sub } } : false) },
      fields: [{ name: "owner", type: "text" }],
    }),
    defineCollection({ slug: "posts", fields: [{ name: "title", type: "text" }] }),
  ];
  const navigation = [
    defineWorkspace({ slug: "task-desk", label: "Tasks", collection: "tasks", badge: { count: true } }),
    defineWorkspace({ slug: "post-desk", label: "Posts", collection: "posts", badge: { count: true } }),
  ];

  let db: CountingAdapter;
  let app: Awaited<ReturnType<typeof createDyrectedApp>>;
  let ann: string;

  const build = async (extra: Record<string, unknown> = {}) =>
    createDyrectedApp(defineConfig({ db, collections, globals: [], admin: { navigation }, ...extra }));

  const badges = async (token?: string, preferences?: unknown) => {
    const res = await app.request("/api/admin/navigation/badges", {
      method: preferences ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: preferences ? JSON.stringify({ preferences }) : undefined,
    });
    return ((await res.json()) as any).badges;
  };

  const customWorkspace = (collection: string) => ({
    items: [{ slug: "mine", label: "Mine", views: [{ slug: "v", label: "v", collection, badge: { count: true } }] }],
  });

  beforeEach(async () => {
    db = new CountingAdapter();
    app = await build();
    await db.create({ collection: "users", data: { id: "ann", email: "ann@corp.com", roles: ["viewer"] } });
    ann = await signCollectionToken({ sub: "ann", email: "ann@corp.com", collection: "users", roles: ["viewer"] });
    await db.create({ collection: "secrets", data: { id: "s1", code: "x" } });
    await db.create({ collection: "tasks", data: { id: "t1", owner: "ann" } });
    await db.create({ collection: "tasks", data: { id: "t2", owner: "bob" } });
    await db.create({ collection: "posts", data: { id: "p1" } });
  });

  it("does not count a collection the user may not read, whatever their preferences ask for", async () => {
    expect((await badges(ann, customWorkspace("secrets")))["mine:v"]).toBeUndefined();
  });

  it("does not count a collection the project does not declare", async () => {
    await db.create({ collection: "__role_preferences", data: { id: "r" } });
    expect((await badges(ann, customWorkspace("__role_preferences")))["mine:v"]).toBeUndefined();
  });

  it("counts only the rows the user may read", async () => {
    expect((await badges(ann))["task-desk"]).toEqual({ count: 1, variant: "default" });
    expect((await badges(ann, customWorkspace("tasks")))["mine:v"]).toEqual({ count: 1, variant: "default" });
  });

  it("still counts a readable collection for a workspace the user made", async () => {
    expect((await badges(ann, customWorkspace("posts")))["mine:v"]).toEqual({ count: 1, variant: "default" });
  });

  it("applies the same limits when the adapter cannot aggregate", async () => {
    (db as any).aggregate = undefined;
    expect((await badges(ann, customWorkspace("secrets")))["mine:v"]).toBeUndefined();
    expect((await badges(ann))["task-desk"]).toEqual({ count: 1, variant: "default" });
  });

  it("shows signed-out callers no menu and no counts", async () => {
    const tree = (await (await app.request("/api/admin/navigation")).json()) as any;

    expect(tree).toEqual({ groups: [], ungrouped: [] });
    expect(await badges()).toEqual({});
    expect(await badges(undefined, customWorkspace("posts"))).toEqual({});
  });

  it("serves signed-out callers when the schema is public", async () => {
    app = await build({ exposeSchemaPublicly: true });

    expect((await badges())["post-desk"]).toEqual({ count: 1, variant: "default" });
  });
});
