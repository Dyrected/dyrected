import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineCollection, defineConfig } from "../index.js";
import { normalizeConfig } from "../utils/config.js";
import { SEED_LEDGER_COLLECTION, ensureKeyedSeeds } from "../services/keyed-seed.js";
import { InMemoryAdapter } from "./mocks.js";

const forms = (rows: Record<string, unknown>[]) =>
  defineCollection({
    slug: "forms",
    fields: [
      { name: "slug", type: "text" },
      { name: "name", type: "text" },
    ],
    access: { read: "true", create: "true", update: "true", delete: "true" },
    initialDataKey: "slug",
    initialData: rows,
  });

const contact = { id: "contact-us", slug: "contact-us", name: "Contact us" };
const quote = { id: "quote", slug: "quote", name: "Ask for a quote" };

describe("initialDataKey", () => {
  let db: InMemoryAdapter;

  beforeEach(() => {
    db = new InMemoryAdapter();
  });

  const app = (rows: Record<string, unknown>[]) => createDyrectedApp(defineConfig({ collections: [forms(rows)], globals: [], db }));
  const names = async (server: Awaited<ReturnType<typeof app>>, query = "") => {
    const response = await server.request(`/api/collections/forms${query}`);
    return ((await response.json()) as { docs: { name: string }[] }).docs.map((doc) => doc.name).sort();
  };

  it("creates a row on a filtered read, as a page asking for one form does", async () => {
    expect(await names(await app([contact]), "?where[slug][equals]=contact-us")).toEqual(["Contact us"]);
  });

  it("adds a new row when other documents already exist", async () => {
    await db.create({ collection: "forms", data: { id: "a", slug: "mine", name: "Mine" } });

    expect(await names(await app([contact, quote]))).toEqual(["Ask for a quote", "Contact us", "Mine"]);
  });

  it("keeps an editor's change and does not bring back a deleted row", async () => {
    await names(await app([contact, quote]));
    await db.update({ collection: "forms", id: "contact-us", data: { name: "Talk to us" } });
    await db.delete({ collection: "forms", id: "quote" });

    // A fresh app, as after a deploy.
    expect(await names(await app([contact, quote]))).toEqual(["Talk to us"]);
  });

  it("leaves a document an editor already made under the same key", async () => {
    await db.create({ collection: "forms", data: { id: "a", slug: "contact-us", name: "Ours" } });

    expect(await names(await app([contact]))).toEqual(["Ours"]);
  });

  it("creates each row once when reads arrive together", async () => {
    const server = await app([contact]);

    await Promise.all([names(server), names(server), names(server)]);

    expect(await names(server)).toEqual(["Contact us"]);
  });

  it("retries a row that failed, without failing the read", async () => {
    const collection = forms([contact]);
    const create = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue(undefined);
    const onError = vi.fn();

    await ensureKeyedSeeds(collection, { db, create, onError });
    await ensureKeyedSeeds(collection, { db, create, onError });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(2);
    expect(await db.findOne({ collection: SEED_LEDGER_COLLECTION, id: "forms:contact-us" })).toMatchObject({ status: "done" });
  });

  it("refuses rows that cannot be told apart", () => {
    expect(() => normalizeConfig({ collections: [forms([contact, contact])], globals: [], db })).toThrow(/two initialData rows/);
    expect(() => normalizeConfig({ collections: [forms([{ name: "No slug" }])], globals: [], db })).toThrow(/needs a text value/);
  });
});
