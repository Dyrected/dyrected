import { describe, it, expect, vi } from "vitest";
import { defineCollection } from "../index.js";
import { normalizeConfig } from "../utils/config.js";
import { CollectionService, type RequestScope } from "../services/collection.service.js";
import { ServiceError } from "../services/errors.js";
import type { AuthenticatedUser, DyrectedConfig } from "../types/index.js";
import { InMemoryAdapter } from "./mocks.js";

const editor: AuthenticatedUser = { sub: "u1", collection: "users", roles: ["editor"] };

async function setup(options: { beforeRead?: () => void } = {}) {
  const db = new InMemoryAdapter();
  const users = defineCollection({ slug: "users", auth: true, fields: [{ name: "name", type: "text" }] });
  const posts = defineCollection({
    slug: "posts",
    access: { read: ({ user }) => Boolean(user) },
    hooks: { beforeRead: [({ query }: any) => (options.beforeRead?.(), query)] },
    fields: [
      { name: "title", type: "text" },
      { name: "notes", type: "text", access: { read: () => false } },
      { name: "author", type: "relationship", relationTo: "users" },
    ],
  });
  const config = normalizeConfig({ collections: [users, posts], globals: [], db } as unknown as DyrectedConfig);
  await db.create({ collection: "users", data: { id: "a1", email: "a@x.com", password: "hash", name: "Ada" } });
  await db.create({ collection: "posts", data: { id: "p1", title: "Hello", notes: "private", author: "a1" } });

  const service = new CollectionService(config.collections.find((c) => c.slug === "posts")!);
  const scope = (extra: Partial<RequestScope> = {}): RequestScope => ({
    config,
    req: { query: {}, headers: {} },
    ...extra,
  });
  return { db, config, service, scope };
}

describe("CollectionService reads without an HTTP request", () => {
  it("applies collection access to an anonymous caller", async () => {
    const { service, scope } = await setup();
    await expect(service.find({}, scope())).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.findOne({ id: "p1" }, scope())).rejects.toBeInstanceOf(ServiceError);
  });

  it("applies field access when reading as a user", async () => {
    const { service, scope } = await setup();
    const { docs } = await service.find({}, scope({ user: editor }));
    expect(docs[0]).toMatchObject({ title: "Hello" });
    expect(docs[0]).not.toHaveProperty("notes");
    expect(await service.findOne({ id: "p1" }, scope({ user: editor }))).not.toHaveProperty("notes");
  });

  it("skips access rules with overrideAccess but still runs hooks and removes credentials", async () => {
    const beforeRead = vi.fn();
    const { service, scope } = await setup({ beforeRead });
    const { docs } = await service.find({ depth: 1 }, scope({ overrideAccess: true }));

    expect(docs[0].notes).toBe("private");
    expect(docs[0].author).toMatchObject({ name: "Ada" });
    expect(docs[0].author).not.toHaveProperty("password");
    expect(beforeRead).toHaveBeenCalledOnce();
  });

  it("refuses a filter on an unknown field with the body the HTTP API sends", async () => {
    const { service, scope } = await setup();
    await expect(
      service.find({ where: { nope: { equals: 1 } } }, scope({ overrideAccess: true })),
    ).rejects.toMatchObject({ statusCode: 400, body: { code: "INVALID_WHERE", fields: ["nope"] } });
  });

  it("answers 404 for a missing document", async () => {
    const { service, scope } = await setup();
    await expect(service.findOne({ id: "none" }, scope({ overrideAccess: true }))).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("shows drafts to trusted code and hides them from the public", async () => {
    const db = new InMemoryAdapter();
    const pages = defineCollection({ slug: "pages", drafts: true, fields: [{ name: "title", type: "text" }] });
    const config = normalizeConfig({ collections: [pages], globals: [], db } as unknown as DyrectedConfig);
    await db.create({
      collection: "pages",
      data: { id: "d1", title: "Draft", __workflow: { state: "draft", revision: 1 } },
    });
    const service = new CollectionService(config.collections.find((c) => c.slug === "pages")!);
    const req = { query: {}, headers: {} };

    await expect(service.findOne({ id: "d1" }, { config, req })).rejects.toMatchObject({ statusCode: 404 });
    expect(await service.findOne({ id: "d1" }, { config, req, overrideAccess: true })).toMatchObject({
      title: "Draft",
    });
  });

  it("refuses a collection whose members come from an external identity provider", async () => {
    const db = new InMemoryAdapter();
    const admins = defineCollection({ slug: "__admins", auth: true, fields: [] });
    const config = normalizeConfig({
      collections: [admins],
      globals: [],
      db,
      adminAuth: { collectionSlug: "__admins", providers: [{ members: { list: vi.fn() } }] },
    } as unknown as DyrectedConfig);
    const service = new CollectionService(config.collections.find((c) => c.slug === "__admins")!);

    await expect(
      service.find({}, { config, req: { query: {}, headers: {} }, overrideAccess: true }),
    ).rejects.toThrow(/external identity provider/);
  });
});
