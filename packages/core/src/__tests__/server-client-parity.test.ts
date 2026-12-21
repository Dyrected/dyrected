import { describe, expect, it, vi } from "vitest";
import { createDyrectedApp } from "../app.js";
import { bindServerClient, createServerClient } from "../server-client.js";
import type { DyrectedConfig, StorageAdapter } from "../types/index.js";
import { InMemoryAdapter } from "./mocks.js";
import { simplePublishingWorkflow } from "../workflows.js";

const editor = { sub: "u1", collection: "users", roles: ["editor"] };
const isEditor = ({ user }: any) => Boolean(user?.roles?.includes("editor"));

function storage() {
  const files = new Map<string, Uint8Array>();
  const adapter: StorageAdapter = {
    upload: vi.fn(async ({ filename, buffer, mimeType, prefix }) => {
      files.set(`${prefix}/${filename}`, buffer);
      return { filename: `${prefix}/${filename}`, mimeType, url: `https://cdn.test/${prefix}/${filename}`, filesize: buffer.byteLength };
    }),
    delete: vi.fn(async ({ filename }) => void files.delete(filename)),
    getURL: ({ filename }) => `https://cdn.test/${filename}`,
  };
  return { adapter, files };
}

function setup(upload: boolean | object = { allowedMimeTypes: ["application/pdf", "image/*"], maxFileSize: 1000 }, extra: Partial<DyrectedConfig> = {}) {
  const { adapter, files } = storage();
  const config = {
    collections: [{ slug: "media", upload, access: { read: () => true, create: isEditor, update: isEditor }, fields: [{ name: "alt", type: "text" }] }],
    globals: [],
    db: new InMemoryAdapter(),
    storage: adapter,
    ...extra,
  } as unknown as DyrectedConfig;
  return { config, adapter, files, server: createServerClient(config, { allowOverrideAccess: true }) };
}

const pdf = (size = 10, name = "cv.pdf") => new File([new Uint8Array(size)], name, { type: "application/pdf" });

describe("server.collection().upload", () => {
  it("stores the file and creates its document with the other fields", async () => {
    const { server, files } = setup();
    const doc = await server.collection("media").upload(pdf(), { alt: "CV" }, { user: editor });
    expect(doc).toMatchObject({ alt: "CV", mimeType: "application/pdf", createdBy: "u1" });
    expect(doc.id).toBeTruthy();
    expect(files.size).toBe(1);
  });

  it("applies access rules before storing, so a refused upload leaves nothing behind", async () => {
    const { server, adapter } = setup();
    await expect(server.collection("media").upload(pdf())).rejects.toMatchObject({ statusCode: 403 });
    expect(adapter.upload).not.toHaveBeenCalled();
  });

  it("enforces the collection's type and size limits", async () => {
    const { server, adapter } = setup();
    const call = (file: File) => server.collection("media").upload(file, {}, { user: editor });
    await expect(call(new File(["x"], "a.exe", { type: "application/x-msdownload" }))).rejects.toMatchObject({ statusCode: 415 });
    await expect(call(pdf(5000))).rejects.toMatchObject({ statusCode: 413 });
    expect(adapter.upload).not.toHaveBeenCalled();
  });

  it("removes the stored file again when the document cannot be created", async () => {
    const { config, server, adapter, files } = setup();
    vi.spyOn(config.db!, "create").mockRejectedValueOnce(new Error("database down"));
    await expect(server.collection("media").upload(pdf(), {}, { user: editor })).rejects.toThrow("database down");
    expect(adapter.delete).toHaveBeenCalledTimes(1);
    expect(files.size).toBe(0);
  });

  it("refuses a collection that does not take uploads", async () => {
    const { server } = setup(false);
    await expect(server.collection("media").upload(pdf(), {}, { user: editor })).rejects.toMatchObject({ statusCode: 400 });
  });

  it("says so when no storage is configured", async () => {
    const { server } = setup(true, { storage: undefined });
    await expect(server.collection("media").upload(pdf(), {}, { user: editor })).rejects.toMatchObject({ statusCode: 500 });
  });
});

describe("the HTTP upload route", () => {
  const post = async (config: DyrectedConfig, file: File) => {
    const form = new FormData();
    form.set("file", file);
    return (await createDyrectedApp(config)).request("/api/collections/media", { method: "POST", body: form });
  };

  it("rejects an oversized file before anything is stored, as it always has", async () => {
    const { config, adapter } = setup();
    expect((await post(config, pdf(5000))).status).toBe(413);
    expect(adapter.upload).not.toHaveBeenCalled();
  });

  it("refuses an anonymous upload without storing the file", async () => {
    const { config, adapter } = setup();
    expect([401, 403]).toContain((await post(config, pdf())).status);
    expect(adapter.upload).not.toHaveBeenCalled();
  });
});

describe("bindServerClient", () => {
  it("acts as the bound user by default, lets a call name its own, and reports elevated calls", async () => {
    const { server } = setup();
    const onElevated = vi.fn();
    const bound = bindServerClient(server, { user: editor, onElevated });
    await expect(bound.collection("media").upload(pdf())).resolves.toMatchObject({ createdBy: "u1" });
    expect(onElevated).not.toHaveBeenCalled();
    await bound.collection("media").find({}, { overrideAccess: true });
    expect(onElevated).toHaveBeenCalledTimes(1);
    await expect(bound.collection("media").upload(pdf(), {}, { user: { sub: "u9", collection: "users", roles: [] } })).rejects.toMatchObject({ statusCode: 403 });
  });

  it("refuses a client that createServerClient did not make", () => {
    expect(() => bindServerClient({ collection: () => ({}) as never, global: () => ({}) as never }, {})).toThrow(/createServerClient/);
  });
});

describe("server.collection().deleteMany and aggregate", () => {
  function orders() {
    const config = {
      collections: [
        {
          slug: "orders",
          access: { read: ({ user }: any) => user?.roles?.includes("editor") || (user ? { owner: { equals: user.sub } } : false), delete: ({ user, doc }: any) => user?.roles?.includes("editor") && doc?.keep !== true },
          fields: [{ name: "amount", type: "number" }, { name: "owner", type: "text" }, { name: "keep", type: "boolean" }],
        },
      ],
      globals: [],
      db: new InMemoryAdapter(),
    } as unknown as DyrectedConfig;
    return createServerClient(config, { allowOverrideAccess: true });
  }
  const seed = async (server: ReturnType<typeof orders>) => {
    const t = { overrideAccess: true };
    const a = await server.collection("orders").create({ amount: 10, owner: "u1" }, t);
    const b = await server.collection("orders").create({ amount: 30, owner: "u2" }, t);
    const c = await server.collection("orders").create({ amount: 5, owner: "u1", keep: true }, t);
    return { a, b, c };
  };

  it("deleteMany removes what it can and reports the rest without stopping", async () => {
    const server = orders();
    const { a, b, c } = await seed(server);
    const result = await server.collection("orders").deleteMany([a.id, c.id, "missing"], { permanent: true }, { user: editor });
    expect(result.deleted).toEqual([a.id]);
    expect(result.failed.map((entry) => entry.id).sort()).toEqual([c.id, "missing"].sort());
    const left = await server.collection("orders").find({}, { overrideAccess: true });
    expect(left.docs.map((doc: any) => doc.id).sort()).toEqual([b.id, c.id].sort());
  });

  it("aggregate counts and sums only what the caller may read", async () => {
    const server = orders();
    await seed(server);
    const all = await server.collection("orders").aggregate({ orders: { count: "*" }, revenue: { sum: "amount" } }, {}, { user: editor });
    expect(all).toMatchObject({ orders: 3, revenue: 45 });
    const own = await server.collection("orders").aggregate({ orders: { count: "*" }, revenue: { sum: "amount" } }, {}, { user: { sub: "u1", collection: "users", roles: [] } });
    expect(own).toMatchObject({ orders: 2, revenue: 15 });
    await expect(server.collection("orders").aggregate({ orders: { count: "*" } })).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe("server.collection().trash", () => {
  const admin = { sub: "a1", collection: "users", roles: ["admin"] };
  const isAdmin = ({ user }: any) => Boolean(user?.roles?.includes("admin"));
  function setupNotes() {
    const config = {
      collections: [
        {
          slug: "notes",
          access: { read: () => true, create: isAdmin, update: isAdmin, delete: isAdmin },
          fields: [{ name: "title", type: "text" }, { name: "code", type: "text", unique: true }],
        },
      ],
      globals: [],
      db: new InMemoryAdapter(),
    } as unknown as DyrectedConfig;
    const server = createServerClient(config);
    return { server, notes: server.collection("notes") };
  }

  it("lists a deleted document, then restores it with its old id", async () => {
    const { notes } = setupNotes();
    const doc = await notes.create({ title: "One", code: "A" }, { user: admin });
    await notes.delete(doc.id, {}, { user: admin });
    expect((await notes.find({}, { user: admin })).docs).toHaveLength(0);

    const listed = await notes.trash.list({}, { user: admin });
    expect(listed.docs).toHaveLength(1);
    expect(listed.docs[0]).toMatchObject({ docId: doc.id, snapshot: { title: "One" } });

    const back = await notes.trash.restore(doc.id, { overrides: { title: "One again" } }, { user: admin });
    expect(back).toMatchObject({ id: doc.id, title: "One again" });
    expect((await notes.trash.list({}, { user: admin })).docs).toHaveLength(0);
  });

  it("refuses to restore over a taken unique value, and says which field clashes", async () => {
    const { notes } = setupNotes();
    const first = await notes.create({ title: "One", code: "A" }, { user: admin });
    await notes.delete(first.id, {}, { user: admin });
    await notes.create({ title: "Two", code: "A" }, { user: admin });
    await expect(notes.trash.restore(first.id, {}, { user: admin })).rejects.toMatchObject({
      statusCode: 409,
      body: { code: "restore-conflict", conflicts: [{ field: "code", value: "A" }] },
    });
  });

  it("restoreMany restores what it can and reports the rest", async () => {
    const { notes } = setupNotes();
    const a = await notes.create({ title: "A", code: "1" }, { user: admin });
    const b = await notes.create({ title: "B", code: "2" }, { user: admin });
    await notes.deleteMany([a.id, b.id], {}, { user: admin });
    const result = await notes.trash.restoreMany([a.id, "ghost"], { user: admin });
    expect(result.restored).toEqual([a.id]);
    expect(result.failed).toEqual([{ id: "ghost", error: "Not Found" }]);
  });

  it("keeps, purges and empties, and only for those who may delete", async () => {
    const { notes } = setupNotes();
    const a = await notes.create({ title: "A", code: "1" }, { user: admin });
    const b = await notes.create({ title: "B", code: "2" }, { user: admin });
    await notes.deleteMany([a.id, b.id], {}, { user: admin });

    await expect(notes.trash.list({}, { user: editor })).rejects.toMatchObject({ statusCode: 403 });
    await expect(notes.trash.purge(a.id, { user: editor })).rejects.toMatchObject({ statusCode: 403 });

    expect(await notes.trash.keep(a.id, { purgeAt: null }, { user: admin })).toEqual({ purgeAt: null });
    await notes.trash.purge(a.id, { user: admin });
    await expect(notes.trash.get(a.id, { user: admin })).rejects.toMatchObject({ statusCode: 404 });
    expect(await notes.trash.empty({ user: admin })).toEqual({ purged: 1 });
  });

});

describe("server.collection().replaceFile and folders", () => {
  it("replaces the file, keeps the document, and removes the old file", async () => {
    const { server, files } = setup();
    const media = server.collection("media");
    const doc = await media.upload(pdf(10, "old.pdf"), { alt: "Keep me" }, { user: editor });
    const [oldKey] = [...files.keys()];
    const next = await media.replaceFile(doc.id, pdf(20, "new.pdf"), { user: editor });
    expect(next).toMatchObject({ id: doc.id, alt: "Keep me", originalFilename: "new.pdf" });
    expect(files.has(oldKey)).toBe(false);
    expect(files.size).toBe(1);
  });

  it("refuses a replacement from someone who cannot update, and leaves nothing stored", async () => {
    const { server, files, adapter } = setup(undefined, {});
    const media = server.collection("media");
    const doc = await media.upload(pdf(), {}, { user: editor });
    vi.mocked(adapter.upload).mockClear();
    await expect(media.replaceFile(doc.id, pdf())).rejects.toMatchObject({ statusCode: 403 });
    expect(adapter.upload).not.toHaveBeenCalled();
    expect(files.size).toBe(1);
  });

  it("makes, nests, renames and removes folders", async () => {
    const { server } = setup();
    const folders = server.collection("media").folders;
    const clients = await folders.create({ name: "Clients" }, { user: editor });
    const acme = await folders.create({ name: "Acme Ltd", parentId: clients.id }, { user: editor });
    expect(acme).toMatchObject({ path: "/clients/acme-ltd", parentId: clients.id, collection: "media" });
    expect(await folders.update(acme.id, { name: "Acme" }, { user: editor })).toMatchObject({ name: "Acme", slug: "acme" });
    expect((await folders.list({ user: editor })).docs).toHaveLength(2);
    await folders.delete(acme.id, { user: editor });
    await expect(folders.delete(acme.id, { user: editor })).rejects.toMatchObject({ statusCode: 404 });
    await expect(folders.create({ name: "  " }, { user: editor })).rejects.toMatchObject({ statusCode: 400 });
    await expect(folders.create({ name: "Nope" })).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe("server.collection() workflow and audit", () => {
  function articles() {
    const config = {
      collections: [
        {
          slug: "articles",
          audit: true,
          access: { read: isEditor, create: isEditor, update: isEditor },
          workflow: simplePublishingWorkflow(),
          fields: [{ name: "title", type: "text" }],
        },
      ],
      globals: [],
      db: new InMemoryAdapter(),
    } as unknown as DyrectedConfig;
    return createServerClient(config).collection("articles");
  }

  it("moves a document through a transition and records it in the history", async () => {
    const articles_ = articles();
    const draft = await articles_.create({ title: "Hello" }, { user: editor });
    const published = await articles_.transition(draft.id, "publish", { comment: "Ship it" }, { user: editor });
    expect(published).toMatchObject({ id: draft.id });
    const history = await articles_.workflowHistory(draft.id, {}, { user: editor });
    expect(history.docs).toHaveLength(1);
    await expect(articles_.transition(draft.id, "archive", {}, { user: editor })).rejects.toBeDefined();
    await expect(articles_.workflowHistory(draft.id)).rejects.toMatchObject({ statusCode: 403 });
  });

  it("reads the audit log only with read access", async () => {
    const articles_ = articles();
    const doc = await articles_.create({ title: "Audited" }, { user: editor });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const log = await articles_.audit({}, { user: editor });
    expect(log.docs.some((entry: any) => entry.documentId === doc.id)).toBe(true);
    await expect(articles_.audit()).rejects.toMatchObject({ statusCode: 403 });
  });
});
