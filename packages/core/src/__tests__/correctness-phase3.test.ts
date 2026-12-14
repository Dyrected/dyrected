import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineCollection, defineConfig, defineGlobal } from "../index.js";
import { DuplicateKeyError } from "../utils/errors.js";
import { publishingWorkflow } from "../workflows.js";
import { InMemoryAdapter } from "./mocks.js";

const originalEnv = { ...process.env };

beforeEach(() => {
  process.env.DYRECTED_JWT_SECRET = "dyrected-test-secret";
});

afterEach(() => {
  process.env = { ...originalEnv };
});

const pages = () =>
  defineCollection({
    slug: "pages",
    access: { read: true, create: true, update: true, delete: true },
    fields: [
      { name: "title", type: "text" },
      { name: "slug", type: "text" },
    ] as any,
  } as any);

const settings = (extra: Record<string, unknown> = {}) =>
  defineGlobal({
    slug: "settings",
    access: { read: true, update: true },
    fields: [
      { name: "siteName", type: "text" },
      { name: "tagline", type: "text" },
      { name: "logo", type: "text" },
    ] as any,
    ...extra,
  } as any);

async function createApp(options: { globalExtra?: Record<string, unknown> } = {}) {
  const db = new InMemoryAdapter();
  db.seed("pages", [
    { id: "p1", title: "Home", slug: "home" },
    { id: "p2", title: "About", slug: "about" },
    { id: "p3", title: "Blog", slug: "blog" },
  ]);
  const app = await createDyrectedApp(
    defineConfig({
      collections: [pages()],
      globals: [settings(options.globalExtra)],
      db,
    } as any),
  );
  return { app, db };
}

describe("where parsing on list requests", () => {
  it("filters by the bracket form", async () => {
    const { app } = await createApp();
    const res = await app.request(
      "/api/collections/pages?where[slug][equals]=about",
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.docs.map((d: any) => d.slug)).toEqual(["about"]);
  });

  it("filters by the JSON form", async () => {
    const { app } = await createApp();
    const where = encodeURIComponent(JSON.stringify({ slug: { equals: "blog" } }));
    const res = await app.request(`/api/collections/pages?where=${where}`);
    const body = await res.json();
    expect(body.docs.map((d: any) => d.slug)).toEqual(["blog"]);
  });

  it("combines or conditions written in the bracket form", async () => {
    const { app } = await createApp();
    const res = await app.request(
      "/api/collections/pages?where[or][0][slug][equals]=home&where[or][1][slug][equals]=blog",
    );
    const body = await res.json();
    expect(body.docs.map((d: any) => d.slug).sort()).toEqual(["blog", "home"]);
  });

  it("rejects an unreadable where instead of returning every document", async () => {
    const { app } = await createApp();
    const res = await app.request("/api/collections/pages?where=not-json");
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("INVALID_WHERE");
  });

  it("rejects a where that mixes both spellings", async () => {
    const { app } = await createApp();
    const res = await app.request(
      "/api/collections/pages?where=%7B%7D&where[slug][equals]=home",
    );
    expect(res.status).toBe(400);
  });
});

describe("global PATCH", () => {
  const patch = (app: any, body: unknown, method = "PATCH") =>
    app.request("/api/globals/settings", {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  it("keeps fields that are not in the body", async () => {
    const { app, db } = await createApp();
    await db.updateGlobal({
      slug: "settings",
      data: { siteName: "Acme", tagline: "Hello", logo: "old.png" },
    });

    const res = await patch(app, { logo: "new.png" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      siteName: "Acme",
      tagline: "Hello",
      logo: "new.png",
    });
    expect(await db.getGlobal({ slug: "settings" })).toEqual({
      siteName: "Acme",
      tagline: "Hello",
      logo: "new.png",
    });
  });

  it("clears a field only when it is sent as null", async () => {
    const { app, db } = await createApp();
    await db.updateGlobal({
      slug: "settings",
      data: { siteName: "Acme", tagline: "Hello" },
    });
    const res = await patch(app, { tagline: null });
    expect((await res.json()).tagline).toBeNull();
    expect((await db.getGlobal({ slug: "settings" })).siteName).toBe("Acme");
  });

  it("PUT replaces the whole document", async () => {
    const { app, db } = await createApp();
    await db.updateGlobal({
      slug: "settings",
      data: { siteName: "Acme", tagline: "Hello", logo: "old.png" },
    });
    const res = await patch(app, { siteName: "Only" }, "PUT");
    expect(res.status).toBe(200);
    expect(await db.getGlobal({ slug: "settings" })).toEqual({ siteName: "Only" });
  });

  it("replaces on PATCH when the global opts in to patchMode: replace", async () => {
    const { app, db } = await createApp({ globalExtra: { patchMode: "replace" } });
    await db.updateGlobal({
      slug: "settings",
      data: { siteName: "Acme", tagline: "Hello" },
    });
    await patch(app, { siteName: "Only" });
    expect(await db.getGlobal({ slug: "settings" })).toEqual({ siteName: "Only" });
  });
});

describe("seeding", () => {
  const json = (body: unknown) => ({
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  async function seedApp(options: {
    createAccess?: boolean;
    initialData?: Record<string, unknown>[];
    globalInitialData?: Record<string, unknown>;
  } = {}) {
    const afterChange: unknown[] = [];
    const db = new InMemoryAdapter();
    const app = await createDyrectedApp(
      defineConfig({
        collections: [
          defineCollection({
            slug: "notes",
            access: {
              read: true,
              create: options.createAccess ?? true,
              update: true,
              delete: true,
            },
            initialData: options.initialData,
            hooks: {
              beforeChange: [
                async ({ data }: any) => ({
                  ...data,
                  slug: String(data.title).toLowerCase().replace(/\s+/g, "-"),
                }),
              ],
              afterChange: [
                async ({ doc }: any) => {
                  afterChange.push(doc.title);
                },
              ],
            },
            fields: [
              { name: "title", type: "text" },
              { name: "slug", type: "text" },
              { name: "views", type: "number", defaultValue: 0 },
            ] as any,
          } as any),
        ],
        globals: [
          defineGlobal({
            slug: "site",
            access: { read: true, update: options.createAccess ?? true },
            initialData: options.globalInitialData,
            fields: [
              { name: "name", type: "text" },
              { name: "theme", type: "text", defaultValue: "light" },
            ] as any,
          } as any),
        ],
        db,
      } as any),
    );
    return { app, db, afterChange };
  }

  it("runs hooks and defaults for config initialData", async () => {
    const { app, afterChange } = await seedApp({
      initialData: [{ title: "Hello World" }],
    });
    const res = await app.request("/api/collections/notes");
    const body = await res.json();
    expect(body.docs).toHaveLength(1);
    expect(body.docs[0]).toMatchObject({
      title: "Hello World",
      slug: "hello-world",
      views: 0,
    });
    expect(afterChange).toEqual(["Hello World"]);
  });

  it("starts seeded workflow documents in the workflow's initial state", async () => {
    const db = new InMemoryAdapter();
    const app = await createDyrectedApp(
      defineConfig({
        collections: [
          defineCollection({
            slug: "articles",
            access: { read: true, create: true, update: true, delete: true },
            workflow: publishingWorkflow(),
            fields: [{ name: "title", type: "text" }] as any,
          } as any),
        ],
        globals: [],
        db,
      } as any),
    );

    const res = await app.request("/api/collections/articles/seed", json({
      data: [{ title: "Starter article" }],
    }));
    expect(res.status).toBe(201);

    const stored = await db.find({ collection: "articles", limit: 10 });
    expect(stored.docs).toHaveLength(1);
    expect((stored.docs[0] as any).__workflow).toMatchObject({
      state: "draft",
      revision: 1,
    });
  });

  it("applies defaults when seeding a global from initialData", async () => {
    const { app } = await seedApp({ globalInitialData: { name: "Acme" } });
    const res = await app.request("/api/globals/site");
    expect(await res.json()).toMatchObject({ name: "Acme", theme: "light" });
  });

  it("mounts POST /api/collections/:slug/seed", async () => {
    const { app, afterChange } = await seedApp();
    const res = await app.request(
      "/api/collections/notes/seed",
      json({ data: [{ title: "One" }, { title: "Two" }] }),
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ count: 2 });
    expect(afterChange).toEqual(["One", "Two"]);

    const list = await (await app.request("/api/collections/notes")).json();
    expect(list.docs.map((d: any) => d.slug).sort()).toEqual(["one", "two"]);
  });

  it("skips the collection seed when documents already exist", async () => {
    const { app } = await seedApp();
    await app.request("/api/collections/notes/seed", json({ data: [{ title: "One" }] }));
    const again = await app.request(
      "/api/collections/notes/seed",
      json({ data: [{ title: "Two" }] }),
    );
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ count: 0 });
    const list = await (await app.request("/api/collections/notes")).json();
    expect(list.docs).toHaveLength(1);
  });

  it("enforces create access on the collection seed route", async () => {
    const { app } = await seedApp({ createAccess: false });
    const res = await app.request(
      "/api/collections/notes/seed",
      json({ data: [{ title: "One" }] }),
    );
    expect(res.status).toBe(403);
    const list = await (await app.request("/api/collections/notes")).json();
    expect(list.docs).toHaveLength(0);
  });

  it("rejects a malformed seed body", async () => {
    const { app } = await seedApp();
    const res = await app.request(
      "/api/collections/notes/seed",
      json({ data: "nope" }),
    );
    expect(res.status).toBe(400);
  });

  it("mounts POST /api/globals/:slug/seed and enforces update access", async () => {
    const open = await seedApp();
    const ok = await open.app.request(
      "/api/globals/site/seed",
      json({ data: { name: "Acme" } }),
    );
    expect(ok.status).toBe(201);
    expect(await (await open.app.request("/api/globals/site")).json()).toMatchObject({
      name: "Acme",
      theme: "light",
    });

    const closed = await seedApp({ createAccess: false });
    const denied = await closed.app.request(
      "/api/globals/site/seed",
      json({ data: { name: "Acme" } }),
    );
    expect(denied.status).toBe(403);
  });
});

describe("first-user role shape", () => {
  async function firstUserRoles(rolesField: Record<string, unknown> | null) {
    const db = new InMemoryAdapter();
    const app = await createDyrectedApp(
      defineConfig({
        collections: [
          defineCollection({
            slug: "__admins",
            auth: true,
            fields: [
              { name: "name", type: "text" },
              ...(rolesField ? [rolesField] : []),
            ] as any,
          } as any),
        ],
        globals: [],
        db,
      } as any),
    );
    const res = await app.request("/api/collections/__admins/first-user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", password: "a-long-password" }),
    });
    expect(res.status).toBe(200);
    const stored = await db.find({ collection: "__admins", limit: 1 });
    return (stored.docs[0] as any).roles;
  }

  it("stores a string for a single-value select, so the admin's select shows it", async () => {
    expect(
      await firstUserRoles({ name: "roles", type: "select", options: ["admin", "editor"] }),
    ).toBe("admin");
  });

  it("stores an array for a hasMany select", async () => {
    expect(
      await firstUserRoles({
        name: "roles",
        type: "select",
        hasMany: true,
        options: ["admin", "editor"],
      }),
    ).toEqual(["admin"]);
  });

  it("follows the single-value roles select that auth collections get by default", async () => {
    expect(await firstUserRoles(null)).toBe("admin");
  });
});

describe("populated relationships to auth collections", () => {
  async function postsApp() {
    const db = new InMemoryAdapter();
    db.seed("__admins", [
      {
        id: "a1",
        email: "writer@example.com",
        name: "Writer",
        password: "scrypt$not-a-real-hash",
        resetPasswordToken: "reset-me",
        resetPasswordExpires: "2099-01-01T00:00:00.000Z",
        loginAttempts: 2,
        lockUntil: "2099-01-01T00:00:00.000Z",
        roles: "editor",
      },
    ]);
    db.seed("posts", [{ id: "p1", title: "Hello", author: "a1" }]);
    const app = await createDyrectedApp(
      defineConfig({
        collections: [
          defineCollection({
            slug: "__admins",
            auth: true,
            access: { read: true },
            fields: [{ name: "name", type: "text" }] as any,
          } as any),
          defineCollection({
            slug: "posts",
            access: { read: true },
            fields: [
              { name: "title", type: "text" },
              { name: "author", type: "relationship", relationTo: "__admins" },
            ] as any,
          } as any),
        ],
        globals: [],
        db,
      } as any),
    );
    return app;
  }

  const SECRET_KEYS = [
    "password",
    "salt",
    "hash",
    "resetPasswordToken",
    "resetPasswordExpires",
    "loginAttempts",
    "lockUntil",
    "lockedUntil",
  ];

  it("never returns credential fields of a populated author (list)", async () => {
    const app = await postsApp();
    const res = await app.request("/api/collections/posts?depth=1");
    const body = await res.json();
    const author = body.docs[0].author;
    expect(author).toMatchObject({ id: "a1", name: "Writer" });
    for (const key of SECRET_KEYS) expect(author).not.toHaveProperty(key);
  });

  it("never returns credential fields of a populated author (single)", async () => {
    const app = await postsApp();
    const res = await app.request("/api/collections/posts/p1?depth=1");
    const author = (await res.json()).author;
    expect(author).toMatchObject({ id: "a1" });
    for (const key of SECRET_KEYS) expect(author).not.toHaveProperty(key);
  });
});

describe("unique violations", () => {
  class UniqueAdapter extends InMemoryAdapter {
    async create(params: { collection: string; data: any }) {
      const existing = await this.find({ collection: params.collection, limit: 100 });
      if (existing.docs.some((doc: any) => doc.slug === params.data.slug)) {
        throw new DuplicateKeyError(
          'duplicate key value violates unique constraint "pages_slug_key"',
          { field: "slug", value: params.data.slug },
        );
      }
      return super.create(params);
    }
  }

  it("answers 409 with the colliding field and no database internals", async () => {
    const app = await createDyrectedApp(
      defineConfig({
        collections: [pages()],
        globals: [],
        db: new UniqueAdapter(),
      } as any),
    );
    const post = () =>
      app.request("/api/collections/pages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: "Home", slug: "home" }),
      });

    expect((await post()).status).toBe(201);
    const res = await post();
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body).toMatchObject({ error: true, code: "UNIQUE", field: "slug" });
    expect(body.message).toContain("slug");
    expect(body.message).not.toContain("pages_slug_key");
    expect(JSON.stringify(body)).not.toContain("home");
  });
});
