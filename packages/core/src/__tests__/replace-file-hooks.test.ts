import { describe, it, expect, vi } from "vitest";
import { CollectionService, type RequestScope } from "../services/collection.service.js";
import { defineConfig } from "../index.js";
import { InMemoryAdapter } from "./mocks.js";
import type { CollectionConfig } from "../types/index.js";

/** Replacing a file is an update, so it is hooked and audited like one. */
describe("replaceFile", () => {
  async function setup(extra: Partial<CollectionConfig> = {}) {
    const db = new InMemoryAdapter();
    db.seed("media", [{ id: "m1", filename: "old.txt", alt: "Old" }]);
    const removed: string[] = [];
    const storage = {
      upload: async ({ filename, buffer }: any) => ({ filename, url: `/files/${filename}`, filesize: buffer.byteLength }),
      delete: async ({ filename }: any) => void removed.push(filename),
    };
    const collection: CollectionConfig = { slug: "media", upload: true, fields: [{ name: "alt", type: "text" }], ...extra };
    const config = defineConfig({ db, storage: storage as any, collections: [collection], globals: [] });
    const service = new CollectionService(collection);
    const scope: RequestScope = { config, user: { sub: "u1", collection: "users" } as any, req: {} as any, overrideAccess: true };
    const replace = () => service.replaceFile({ id: "m1", file: new File(["new"], "new.txt", { type: "text/plain" }) }, scope);
    const stored = async () => (await db.findOne({ collection: "media", id: "m1" })) as any;
    return { db, replace, removed, stored };
  }

  it("runs the change hooks, with the old document", async () => {
    const beforeChange = vi.fn(({ data }: any) => ({ ...data, alt: "Set by hook" }));
    const afterChange = vi.fn();
    const { replace, stored } = await setup({ hooks: { beforeChange: [beforeChange], afterChange: [afterChange] } });

    await replace();

    expect(beforeChange).toHaveBeenCalledWith(expect.objectContaining({ operation: "update", doc: expect.objectContaining({ filename: "old.txt" }) }));
    expect(afterChange).toHaveBeenCalledWith(expect.objectContaining({ previousDoc: expect.objectContaining({ filename: "old.txt" }) }));
    expect((await stored()).alt).toBe("Set by hook");
    expect((await stored()).updatedBy).toBe("u1");
  });

  it("writes an audit entry", async () => {
    const { db, replace } = await setup({ audit: true });

    await replace();

    await vi.waitFor(async () => {
      const entries = (await db.find({ collection: "__audit" })).docs;
      expect(entries).toMatchObject([{ operation: "update", collection: "media", documentId: "m1" }]);
    });
  });

  it("keeps the old file and removes the new one when a hook refuses", async () => {
    const { replace, removed, stored } = await setup({
      hooks: {
        beforeChange: [
          () => {
            throw new Error("Not this file");
          },
        ],
      },
    });

    await expect(replace()).rejects.toThrow("Not this file");

    expect((await stored()).filename).toBe("old.txt");
    expect(removed).toHaveLength(1);
    expect(removed[0]).not.toBe("old.txt");
  });
});
