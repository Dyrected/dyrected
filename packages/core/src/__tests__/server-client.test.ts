import { describe, expect, it, vi } from "vitest";
import { createDyrectedApp } from "../app.js";
import { createServerClient } from "../server-client.js";
import { defineCollection, defineGlobal } from "../index.js";
import type { DyrectedConfig } from "../types/index.js";
import { InMemoryAdapter } from "./mocks.js";

const editor = { sub: "u1", collection: "users", roles: ["editor"] };
const viewer = { sub: "u2", collection: "users", roles: ["viewer"] };
const isEditor = ({ user }: any) => Boolean(user?.roles?.includes("editor"));

function setup(extra: Partial<DyrectedConfig> = {}) {
  const beforeChange = vi.fn(({ data }: any) => ({ ...data, slug: String(data.title ?? "").toLowerCase() }));
  const posts = defineCollection({
    slug: "posts",
    access: { read: isEditor, create: isEditor, update: isEditor, delete: isEditor },
    hooks: { beforeChange: [beforeChange] },
    fields: [
      { name: "title", type: "text" },
      { name: "slug", type: "text" },
      { name: "secret", type: "text", access: { read: () => false, update: () => false } },
    ],
  });
  const settings = defineGlobal({
    slug: "settings",
    access: { update: isEditor },
    fields: [
      { name: "siteName", type: "text" },
      { name: "tagline", type: "text" },
    ],
  });
  const config = { collections: [posts], globals: [settings], db: new InMemoryAdapter(), ...extra } as DyrectedConfig;
  return { server: createServerClient(config, { allowOverrideAccess: true }), beforeChange };
}

describe("createServerClient", () => {
  it("applies access rules when there is no user", async () => {
    const { server } = setup();
    await expect(server.collection("posts").create({ title: "Hi" })).rejects.toMatchObject({ statusCode: 403 });
    await expect(server.collection("posts").find()).rejects.toMatchObject({ statusCode: 403 });
  });

  it("applies the given user's access rules", async () => {
    const { server } = setup();
    await expect(server.collection("posts").create({ title: "Hi" }, { user: viewer })).rejects.toMatchObject({
      statusCode: 403,
    });
    const created = await server.collection("posts").create({ title: "Hi" }, { user: editor });
    expect(created).toMatchObject({ title: "Hi", slug: "hi", createdBy: "u1" });
  });

  it("skips access rules but still runs hooks with overrideAccess", async () => {
    const { server, beforeChange } = setup();
    const trusted = { overrideAccess: true };
    const created = await server.collection("posts").create({ title: "Seed", secret: "s" }, trusted);
    expect(beforeChange).toHaveBeenCalledTimes(1);
    expect(beforeChange.mock.calls[0][0].req).toMatchObject({ source: "local" });
    expect(created.secret).toBe("s");

    const updated = await server.collection("posts").update(created.id, { title: "Seeded" }, trusted);
    expect(updated).toMatchObject({ slug: "seeded", secret: "s" });
  });

  it("hides fields the user may not read, and ignores ones they may not write", async () => {
    const { server } = setup();
    const posts = server.collection("posts");
    const created = await posts.create({ title: "A", secret: "keep" }, { overrideAccess: true });
    const updated = await posts.update(created.id, { secret: "changed" }, { user: editor });
    expect(updated).not.toHaveProperty("secret");
    expect((await posts.findOne(created.id, {}, { overrideAccess: true })).secret).toBe("keep");
  });

  it("deletes a document", async () => {
    const { server } = setup();
    const posts = server.collection("posts");
    const { id } = await posts.create({ title: "Gone" }, { user: editor });
    await expect(posts.delete(id, {}, { user: viewer })).rejects.toMatchObject({ statusCode: 403 });
    await posts.delete(id, {}, { user: editor });
    await expect(posts.findOne(id, {}, { user: editor })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("reads and merges a global", async () => {
    const { server } = setup();
    const settings = server.global("settings");
    await expect(settings.update({ siteName: "X" })).rejects.toMatchObject({ statusCode: 403 });
    await settings.update({ siteName: "Acme", tagline: "Hello" }, { user: editor });
    await settings.update({ tagline: "Hi" }, { user: editor });
    expect(await settings.get()).toMatchObject({ siteName: "Acme", tagline: "Hi" });
  });

  it("answers 404 for an unknown slug", async () => {
    const { server } = setup();
    await expect(server.collection("nope").find()).rejects.toMatchObject({ statusCode: 404 });
    await expect(server.global("nope").get()).rejects.toMatchObject({ statusCode: 404 });
  });

  it("hides another project's collection unless access is overridden", async () => {
    const invoices = defineCollection({ slug: "invoices", projectId: "acme", fields: [] });
    const config = { collections: [invoices], globals: [], db: new InMemoryAdapter() } as unknown as DyrectedConfig;
    const server = createServerClient(config, { allowOverrideAccess: true });
    const invoiceList = server.collection("invoices");

    await expect(invoiceList.find()).rejects.toMatchObject({ statusCode: 404 });
    await expect(invoiceList.find({}, { projectId: "globex" })).rejects.toMatchObject({ statusCode: 404 });
    await expect(invoiceList.find({}, { projectId: "acme" })).resolves.toMatchObject({ total: 0 });
    await expect(invoiceList.find({}, { overrideAccess: true })).resolves.toMatchObject({ total: 0 });
  });

  it("gives hooks a request they can read the way they would over HTTP", async () => {
    const seen: Record<string, unknown>[] = [];
    const notes = defineCollection({
      slug: "notes",
      fields: [{ name: "title", type: "text" }],
      hooks: {
        beforeChange: [
          ({ data, req }: any) => {
            seen.push({
              header: req.header("x-api-key"),
              allHeaders: req.header(),
              query: req.query(),
              property: req.headers?.["x-api-key"],
              raw: req.raw.headers.get("x-api-key"),
              method: req.method,
              path: req.path,
              source: req.source,
            });
            return data;
          },
        ],
      },
    });
    const server = createServerClient({ collections: [notes], globals: [], db: new InMemoryAdapter() } as unknown as DyrectedConfig, { allowOverrideAccess: true });

    const created = await server.collection("notes").create({ title: "A" }, { overrideAccess: true });
    await server.collection("notes").update(created.id, { title: "B" }, { overrideAccess: true });

    expect(seen).toEqual([
      { header: undefined, allHeaders: {}, query: {}, property: undefined, raw: null, method: "POST", path: "/api/collections/notes", source: "local" },
      { header: undefined, allHeaders: {}, query: {}, property: undefined, raw: null, method: "PATCH", path: `/api/collections/notes/${created.id}`, source: "local" },
    ]);
  });

  it("hands a hook the same kind of request over HTTP and locally", async () => {
    const kinds: string[][] = [];
    const notes = defineCollection({
      slug: "notes",
      fields: [{ name: "title", type: "text" }],
      hooks: {
        beforeChange: [
          ({ data, req }: any) => {
            kinds.push([typeof req.header, typeof req.query, typeof req.raw?.headers?.get, req.method]);
            return { ...data, key: req.header("x-api-key") ?? null };
          },
        ],
      },
    });
    const config = { collections: [notes], globals: [], db: new InMemoryAdapter() } as unknown as DyrectedConfig;

    const app = await createDyrectedApp(config);
    const res = await app.request("/api/collections/notes", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": "k1" },
      body: JSON.stringify({ title: "A" }),
    });
    expect((await res.json()).key).toBe("k1");

    const local = await createServerClient(config, { allowOverrideAccess: true }).collection("notes").create({ title: "B" }, { overrideAccess: true });
    expect(local.key).toBeNull();

    expect(kinds).toEqual([
      ["function", "function", "function", "POST"],
      ["function", "function", "function", "POST"],
    ]);
  });

  it("refuses a collection whose members come from an external identity provider", async () => {
    const admins = defineCollection({ slug: "__admins", auth: true, fields: [] });
    const server = createServerClient({
      collections: [admins],
      globals: [],
      db: new InMemoryAdapter(),
      adminAuth: { collectionSlug: "__admins", providers: [{ members: { list: vi.fn() } }] },
    } as unknown as DyrectedConfig, { allowOverrideAccess: true });

    await expect(server.collection("__admins").find({}, { overrideAccess: true })).rejects.toThrow(
      /external identity provider/,
    );
  });

  describe("overrideAccess must be switched on for the client", () => {
    const build = (allowOverrideAccess?: boolean) => {
      const posts = defineCollection({ slug: "posts", access: { read: () => false, create: () => false }, fields: [{ name: "title", type: "text" }] });
      return createServerClient(
        { collections: [posts], globals: [], db: new InMemoryAdapter() } as unknown as DyrectedConfig,
        { allowOverrideAccess },
      );
    };

    it("throws on any method when the client was not created with allowOverrideAccess", async () => {
      const posts = build().collection("posts");
      const message = /overrideAccess is not enabled on this server client/;
      await expect(posts.find({}, { overrideAccess: true })).rejects.toThrow(message);
      await expect(posts.create({ title: "A" }, { overrideAccess: true })).rejects.toThrow(message);
      await expect(posts.findOne("x", {}, { overrideAccess: true })).rejects.toThrow(message);
    });

    it("still applies the access rules to ordinary calls", async () => {
      const posts = build().collection("posts");
      await expect(posts.find({})).rejects.toMatchObject({ statusCode: 403 });
      await expect(posts.create({ title: "A" })).rejects.toMatchObject({ statusCode: 403 });
    });

    it("lets a client created with allowOverrideAccess skip the access rules", async () => {
      const posts = build(true).collection("posts");
      const created = await posts.create({ title: "A" }, { overrideAccess: true });
      expect(created.title).toBe("A");
    });
  });
});
