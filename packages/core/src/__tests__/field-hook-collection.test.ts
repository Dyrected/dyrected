import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineCollection, defineConfig, defineGlobal } from "../index.js";
import { InMemoryAdapter } from "./mocks.js";

const originalEnv = { ...process.env };

beforeEach(() => {
  process.env.DYRECTED_JWT_SECRET = "dyrected-test-secret";
});

afterEach(() => {
  process.env = { ...originalEnv };
});

type Seen = { phase: string; collection: string | undefined };

/** One hook shared by several collections, as a real project would write it. */
function setup() {
  const seen: Seen[] = [];
  const record =
    (phase: string) =>
    ({ value, collection }: { value: unknown; collection?: string }) => {
      seen.push({ phase, collection });
      return value;
    };

  const tagged = (name: string) => ({
    name,
    type: "text",
    hooks: { beforeChange: [record("beforeChange")], afterRead: [record("afterRead")] },
  });

  const db = new InMemoryAdapter();
  db.seed("articles", [{ id: "a1", title: "Hello", items: [{ label: "one" }] }]);

  const app = createDyrectedApp(
    defineConfig({
      collections: [
        defineCollection({
          slug: "articles",
          access: { read: true, create: true, update: true },
          fields: [
            tagged("title"),
            { name: "items", type: "array", fields: [tagged("label")] },
          ] as never,
        } as never),
        defineCollection({
          slug: "pages",
          access: { read: true, create: true, update: true },
          fields: [tagged("title")] as never,
        } as never),
      ],
      globals: [
        defineGlobal({
          slug: "settings",
          access: { read: true, update: true },
          fields: [tagged("siteName")] as never,
        } as never),
      ],
      db,
    } as never),
  );

  return { app, seen };
}

const json = (body: unknown) => ({
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

describe("field hooks know which collection they run in", () => {
  it("passes the collection slug to beforeChange on create and update", async () => {
    const { app, seen } = setup();
    const a = await app;

    await a.request("/api/collections/pages", { method: "POST", ...json({ title: "About" }) });
    await a.request("/api/collections/articles/a1", { method: "PATCH", ...json({ title: "Edited" }) });

    const writes = seen.filter((s) => s.phase === "beforeChange").map((s) => s.collection);
    expect(writes).toContain("pages");
    expect(writes).toContain("articles");
    expect(writes).not.toContain(undefined);
  });

  it("passes it to afterRead, so the same hook can tell collections apart", async () => {
    const { app, seen } = setup();
    const a = await app;

    await a.request("/api/collections/articles/a1");

    const reads = seen.filter((s) => s.phase === "afterRead");
    expect(reads.length).toBeGreaterThan(0);
    expect(new Set(reads.map((s) => s.collection))).toEqual(new Set(["articles"]));
  });

  it("reaches hooks nested inside array rows", async () => {
    const { app, seen } = setup();
    const a = await app;

    await a.request("/api/collections/articles/a1", {
      method: "PATCH",
      ...json({ items: [{ label: "one" }, { label: "two" }] }),
    });

    // the `label` hook runs once per row, and each sees the collection
    const nested = seen.filter((s) => s.phase === "beforeChange" && s.collection === "articles");
    expect(nested.length).toBeGreaterThanOrEqual(2);
  });

  it("passes a global's slug", async () => {
    const { app, seen } = setup();
    const a = await app;

    await a.request("/api/globals/settings", { method: "PATCH", ...json({ siteName: "New" }) });

    expect(seen.filter((s) => s.phase === "beforeChange").map((s) => s.collection)).toContain("settings");
  });
});
