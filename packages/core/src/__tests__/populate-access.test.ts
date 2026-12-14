import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetWithheldRelatedWarnings } from "../services/population.service.js";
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

type Access = Record<string, unknown>;

/**
 * `posts` is public and points at `targets` (and, for uploads, `media`).
 * `targetAccess` is the rule under test for the related collection.
 */
async function setup(options: {
  targetAccess?: Access;
  targetFields?: unknown[];
  posts?: Record<string, unknown>[];
  targets?: Record<string, unknown>[];
}) {
  const db = new InMemoryAdapter();
  const password = await hashPassword("correct-password");
  db.seed("__users", [
    { id: "u1", email: "member@example.com", password, roles: "member", status: "active" },
  ]);
  db.seed(
    "targets",
    options.targets ?? [
      { id: "t1", name: "Visible", secret: "classified", status: "published" },
      { id: "t2", name: "Hidden", secret: "classified", status: "draft" },
    ],
  );
  db.seed(
    "posts",
    options.posts ?? [{ id: "p1", title: "Hello", target: "t1", others: ["t1", "t2"] }],
  );

  const app = await createDyrectedApp(
    defineConfig({
      collections: [
        defineCollection({
          slug: "__users",
          auth: true,
          access: { read: true },
          fields: [] as any,
        } as any),
        defineCollection({
          slug: "targets",
          access: options.targetAccess ?? {},
          fields: (options.targetFields ?? [
            { name: "name", type: "text" },
            { name: "secret", type: "text" },
            { name: "status", type: "text" },
          ]) as any,
        } as any),
        defineCollection({
          slug: "posts",
          access: { read: true },
          fields: [
            { name: "title", type: "text" },
            { name: "target", type: "relationship", relationTo: "targets" },
            { name: "others", type: "relationship", relationTo: "targets", hasMany: true },
          ] as any,
        } as any),
      ],
      globals: [],
      db,
    } as any),
  );

  const token = async () =>
    (
      await (
        await app.request("/api/collections/__users/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: "member@example.com", password: "correct-password" }),
        })
      ).json()
    ).token as string;

  const get = (path: string, bearer?: string) =>
    app.request(path, bearer ? { headers: { authorization: `Bearer ${bearer}` } } : undefined);

  return { app, db, token, get };
}

describe("populated relationships respect the target collection's read access", () => {
  it("leaves a read:false target as its bare ID (single, many, list, and by id)", async () => {
    const { get } = await setup({ targetAccess: { read: false } });

    const list = await (await get("/api/collections/posts?depth=1")).json();
    expect(list.docs[0].target).toBe("t1");
    expect(list.docs[0].others).toEqual(["t1", "t2"]);

    const one = await (await get("/api/collections/posts/p1?depth=1")).json();
    expect(one.target).toBe("t1");
    expect(one.others).toEqual(["t1", "t2"]);
  });

  it("does not reveal anything the direct route would refuse", async () => {
    const { get } = await setup({ targetAccess: { read: false } });
    expect((await get("/api/collections/targets/t1")).status).toBe(403);
    const body = JSON.stringify(await (await get("/api/collections/posts/p1?depth=1")).json());
    expect(body).not.toContain("classified");
    expect(body).not.toContain("Visible");
  });

  it("populates when the viewer passes a role rule, and not otherwise", async () => {
    const { get, token } = await setup({ targetAccess: { read: "user != null" } });

    const anonymous = await (await get("/api/collections/posts/p1?depth=1")).json();
    expect(anonymous.target).toBe("t1");

    const signedIn = await (await get("/api/collections/posts/p1?depth=1", await token())).json();
    expect(signedIn.target).toMatchObject({ id: "t1", name: "Visible" });
  });

  it("applies a row-level constraint per related document", async () => {
    const { get } = await setup({
      targetAccess: { read: () => ({ status: { equals: "published" } }) },
    });
    const post = await (await get("/api/collections/posts/p1?depth=1")).json();
    expect(post.target).toMatchObject({ id: "t1", name: "Visible" });
    // t1 is published, t2 is a draft: only the first is populated.
    expect(post.others[0]).toMatchObject({ id: "t1" });
    expect(post.others[1]).toBe("t2");
  });

  it("populates normally when the target has no read rule (open by default)", async () => {
    const { get } = await setup({ targetAccess: {} });
    const post = await (await get("/api/collections/posts/p1?depth=1")).json();
    expect(post.target).toMatchObject({ id: "t1", name: "Visible" });
  });

  it("hides fields the viewer may not read inside a populated document", async () => {
    const { get, token } = await setup({
      targetAccess: { read: true },
      targetFields: [
        { name: "name", type: "text" },
        { name: "secret", type: "text", access: { read: "user != null" } },
        { name: "status", type: "text" },
      ],
    });

    const anonymous = await (await get("/api/collections/posts/p1?depth=1")).json();
    expect(anonymous.target).toMatchObject({ id: "t1", name: "Visible" });
    expect(anonymous.target).not.toHaveProperty("secret");

    const signedIn = await (await get("/api/collections/posts/p1?depth=1", await token())).json();
    expect(signedIn.target.secret).toBe("classified");
  });

  it("does not re-add a hidden field through its defaultValue", async () => {
    const { get } = await setup({
      targetAccess: { read: true },
      targetFields: [
        { name: "name", type: "text" },
        { name: "secret", type: "text", defaultValue: "fallback", access: { read: false } },
      ],
    });
    const post = await (await get("/api/collections/posts/p1?depth=1")).json();
    expect(post.target).not.toHaveProperty("secret");
  });
});

describe("telling the site owner why a related document is missing", () => {
  it("logs once per collection, naming the rule and the upgrade guide", async () => {
    resetWithheldRelatedWarnings();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const { get } = await setup({ targetAccess: { read: false } });
      await get("/api/collections/posts/p1?depth=1");
      await get("/api/collections/posts?depth=1");

      const messages = warn.mock.calls.map((call) => String(call[0]));
      const withheld = messages.filter((m) => m.includes("returned as IDs"));
      expect(withheld).toHaveLength(1);
      expect(withheld[0]).toContain('"targets"');
      expect(withheld[0]).toContain("targets.access.read");
      expect(withheld[0]).toContain("upgrading-from-2-26");
    } finally {
      warn.mockRestore();
    }
  });

  it("stays quiet when every related document is readable", async () => {
    resetWithheldRelatedWarnings();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const { get } = await setup({ targetAccess: {} });
      await get("/api/collections/posts/p1?depth=1");
      expect(warn.mock.calls.some((c) => String(c[0]).includes("returned as IDs"))).toBe(false);
    } finally {
      warn.mockRestore();
    }
  });
});

describe("joins follow the target collection's read rule", () => {
  async function joinApp(commentsRead: unknown) {
    const db = new InMemoryAdapter();
    db.seed("posts", [{ id: "p1", title: "Hello" }]);
    db.seed("comments", [
      { id: "c1", post: "p1", body: "Nice", status: "published" },
      { id: "c2", post: "p1", body: "Spam", status: "draft" },
      { id: "c3", post: "p1", body: "Great", status: "published" },
    ]);
    const app = await createDyrectedApp(
      defineConfig({
        collections: [
          defineCollection({
            slug: "posts",
            access: { read: true },
            fields: [
              { name: "title", type: "text" },
              { name: "comments", type: "join", collection: "comments", on: "post" },
            ] as any,
          } as any),
          defineCollection({
            slug: "comments",
            access: { read: commentsRead },
            fields: [
              { name: "post", type: "text" },
              { name: "body", type: "text" },
              { name: "status", type: "text" },
            ] as any,
          } as any),
        ],
        globals: [],
        db,
      } as any),
    );
    return app;
  }

  it("is empty, with no count, when the target refuses reads", async () => {
    const app = await joinApp(false);
    const post = await (await app.request("/api/collections/posts/p1?depth=1")).json();
    expect(post.comments).toEqual({ docs: [], hasNextPage: false, totalDocs: 0 });
  });

  it("lists, and counts, only the documents a row filter allows", async () => {
    const app = await joinApp(() => ({ status: { equals: "published" } }));
    const post = await (await app.request("/api/collections/posts/p1?depth=1")).json();
    expect(post.comments.docs.map((d: any) => d.id).sort()).toEqual(["c1", "c3"]);
    expect(post.comments.totalDocs).toBe(2);
    expect(JSON.stringify(post)).not.toContain("Spam");
  });

  it("lists everything when the target is open", async () => {
    const app = await joinApp(true);
    const post = await (await app.request("/api/collections/posts/p1?depth=1")).json();
    expect(post.comments.totalDocs).toBe(3);
  });
});

describe("populated documents inside globals and nested fields", () => {
  it("applies the same rule when a global populates a relationship", async () => {
    const db = new InMemoryAdapter();
    db.seed("targets", [{ id: "t1", name: "Visible" }]);
    await db.updateGlobal({ slug: "site", data: { featured: "t1" } });
    const app = await createDyrectedApp(
      defineConfig({
        collections: [
          defineCollection({
            slug: "targets",
            access: { read: false },
            fields: [{ name: "name", type: "text" }] as any,
          } as any),
        ],
        globals: [
          defineGlobal({
            slug: "site",
            access: { read: true },
            fields: [
              { name: "featured", type: "relationship", relationTo: "targets" },
            ] as any,
          } as any),
        ],
        db,
      } as any),
    );
    const res = await app.request("/api/globals/site?depth=1");
    expect((await res.json()).featured).toBe("t1");
  });
});
