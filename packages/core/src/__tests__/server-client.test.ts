import { describe, expect, it, vi } from "vitest";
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
  return { server: createServerClient(config), beforeChange };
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
    const server = createServerClient(config);
    const invoiceList = server.collection("invoices");

    await expect(invoiceList.find()).rejects.toMatchObject({ statusCode: 404 });
    await expect(invoiceList.find({}, { projectId: "globex" })).rejects.toMatchObject({ statusCode: 404 });
    await expect(invoiceList.find({}, { projectId: "acme" })).resolves.toMatchObject({ total: 0 });
    await expect(invoiceList.find({}, { overrideAccess: true })).resolves.toMatchObject({ total: 0 });
  });

  it("refuses a collection whose members come from an external identity provider", async () => {
    const admins = defineCollection({ slug: "__admins", auth: true, fields: [] });
    const server = createServerClient({
      collections: [admins],
      globals: [],
      db: new InMemoryAdapter(),
      adminAuth: { collectionSlug: "__admins", providers: [{ members: { list: vi.fn() } }] },
    } as unknown as DyrectedConfig);

    await expect(server.collection("__admins").find({}, { overrideAccess: true })).rejects.toThrow(
      /external identity provider/,
    );
  });
});
