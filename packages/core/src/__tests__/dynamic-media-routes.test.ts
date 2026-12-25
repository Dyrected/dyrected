import { describe, it, expect } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineConfig } from "../index.js";
import { InMemoryAdapter } from "./mocks.js";
import type { CollectionConfig } from "../types/index.js";

/** Folder and file replacement routes for collections loaded per request (`onSchemaFetch`), as on a multi-tenant host. */
describe("media routes on dynamic collections", () => {
  async function createApp(collections: CollectionConfig[] = []) {
    const db = new InMemoryAdapter();
    const stored: string[] = [];
    const removed: string[] = [];
    const prefixes: (string | undefined)[] = [];
    const storage = {
      upload: async ({ filename, mimeType, buffer, prefix }: { filename: string; mimeType: string; buffer: Uint8Array; prefix?: string }) => {
        prefixes.push(prefix);
        stored.push(filename);
        return { filename, url: `/files/${filename}`, mimeType, filesize: buffer.byteLength };
      },
      delete: async ({ filename }: { filename: string }) => void removed.push(filename),
    };
    const app = await createDyrectedApp(
      defineConfig({
        db,
        storage: storage as any,
        collections: [],
        globals: [],
        onSchemaFetch: async () => ({ collections, globals: [] }),
      }),
    );
    const send = (path: string, method = "GET", body?: unknown) =>
      app.request(`http://localhost${path}`, {
        method,
        headers: { "X-Site-Id": "site-1", "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const request = (path: string, method?: string, body?: unknown) => send(`/api/collections/${path}`, method, body);
    const sendFile = (path: string, name: string, method = "POST") => {
      const body = new FormData();
      body.append("file", new File(["content"], name, { type: "text/plain" }));
      return app.request(`http://localhost/api/collections/${path}`, { method, headers: { "X-Site-Id": "site-1" }, body });
    };
    return { send, request, sendFile, stored, removed, prefixes };
  }

  const uploads = (slug: string, access?: CollectionConfig["access"]): CollectionConfig => ({
    slug,
    upload: true,
    fields: [],
    access,
  });

  it("creates, lists, renames and deletes folders", async () => {
    const { request } = await createApp([uploads("media")]);

    const created = await request("media/folders", "POST", { name: "Product shots" });
    expect(created.status).toBe(201);
    const folder = (await created.json()) as { id: string };

    const listed = await request("media/folders");
    expect(listed.status).toBe(200);
    expect(((await listed.json()) as any).docs).toMatchObject([{ name: "Product shots", collection: "media" }]);

    const renamed = await request(`media/folders/${folder.id}`, "PATCH", { name: "Shots" });
    expect(await renamed.json()).toMatchObject({ name: "Shots", slug: "shots" });

    const deleted = await request(`media/folders/${folder.id}`, "DELETE");
    expect(deleted.status).toBe(200);
    expect(((await (await request("media/folders")).json()) as any).docs).toEqual([]);
  });

  it("serves the built-in media collection when the project does not declare one", async () => {
    const { request } = await createApp();

    const listed = await request("media/folders");

    expect(listed.status).toBe(200);
    expect(((await listed.json()) as any).docs).toEqual([]);
  });

  it("serves an upload collection with another name", async () => {
    const { request } = await createApp([uploads("documents")]);

    expect((await request("documents/folders", "POST", { name: "Contracts" })).status).toBe(201);
  });

  it("applies the collection's access rules", async () => {
    const { request } = await createApp([uploads("media", { read: "false", create: "false" })]);

    expect((await request("media/folders")).status).toBe(403);
    expect((await request("media/folders", "POST", { name: "Private" })).status).toBe(403);
  });

  it("leaves a collection without uploads to the document routes", async () => {
    const { request } = await createApp([{ slug: "posts", fields: [] }]);

    const response = await request("posts/folders", "POST", { name: "Nope" });

    expect(response.status).toBe(404);
  });

  it("replaces a file and keeps the document", async () => {
    const { sendFile, stored, removed } = await createApp([uploads("media")]);
    const uploaded = (await (await sendFile("media/media", "first.txt")).json()) as { id: string };

    for (const method of ["POST", "PUT"]) {
      const replaced = await sendFile(`media/media/${uploaded.id}/file`, "second.txt", method);

      expect(replaced.status).toBe(200);
      expect(await replaced.json()).toMatchObject({ id: uploaded.id });
    }
    expect(stored).toHaveLength(3);
    expect(removed).toContain(stored[0]);
  });

  it("refuses a replacement the collection does not allow", async () => {
    const { sendFile, stored } = await createApp([uploads("media", { update: "false" })]);
    const uploaded = (await (await sendFile("media/media", "first.txt")).json()) as { id: string };

    const replaced = await sendFile(`media/media/${uploaded.id}/file`, "second.txt");

    expect(replaced.status).toBe(403);
    expect(stored).toHaveLength(1);
  });

  it("does not let one collection's routes change another's folders", async () => {
    const { request } = await createApp([uploads("media"), uploads("documents")]);
    const folder = (await (await request("media/folders", "POST", { name: "Photos" })).json()) as { id: string };
    const own = (await (await request("documents/folders", "POST", { name: "Docs" })).json()) as { id: string };

    expect((await request(`documents/folders/${folder.id}`, "PATCH", { name: "Taken" })).status).toBe(404);
    expect((await request(`documents/folders/${folder.id}`, "DELETE")).status).toBe(404);
    expect((await request("documents/folders", "POST", { name: "Child", parentId: folder.id })).status).toBe(404);
    expect((await request(`documents/folders/${own.id}`, "PATCH", { parentId: folder.id })).status).toBe(404);
    expect(((await (await request("media/folders")).json()) as any).docs).toMatchObject([{ name: "Photos" }]);
  });

  it("applies the same access rules on the /api/media shorthand", async () => {
    const { send } = await createApp([uploads("media", { read: "false", create: "false" })]);

    expect((await send("/api/media/folders")).status).toBe(403);
    expect((await send("/api/media/folders", "POST", { name: "Private" })).status).toBe(403);
  });

  it("stores a replacement under the same project as the upload", async () => {
    const { sendFile, prefixes } = await createApp([uploads("media")]);
    const uploaded = (await (await sendFile("media/media", "first.txt")).json()) as { id: string };

    await sendFile(`media/media/${uploaded.id}/file`, "second.txt");

    expect(prefixes).toHaveLength(2);
    expect(prefixes[1]).toBe(prefixes[0]);
  });
});

