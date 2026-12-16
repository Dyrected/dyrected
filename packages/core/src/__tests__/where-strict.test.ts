import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineCollection, defineConfig } from "../index.js";
import {
  analyzeWhereClause,
  describeRejectedWhere,
} from "../utils/where-sanitizer.js";
import { InMemoryAdapter } from "./mocks.js";

const originalEnv = { ...process.env };
beforeEach(() => {
  process.env.DYRECTED_JWT_SECRET = "dyrected-test-secret";
});
afterEach(() => {
  process.env = { ...originalEnv };
});

const fields = [
  { name: "title", type: "text" },
  { name: "status", type: "text" },
  { name: "notes", type: "text", admin: { filterable: false } },
  { name: "body", type: "richText" },
] as any;

async function createApp(extra: Record<string, unknown> = {}) {
  const db = new InMemoryAdapter();
  db.seed("pages", [
    { id: "1", title: "One", status: "live" },
    { id: "2", title: "Two", status: "draft" },
  ]);
  const app = await createDyrectedApp(
    defineConfig({
      collections: [
        defineCollection({
          slug: "pages",
          access: { read: true },
          fields,
        } as any),
      ],
      globals: [],
      db,
      ...extra,
    } as any),
  );
  return app;
}

describe("analyzeWhereClause", () => {
  it("reports unknown and non-filterable fields, including inside or/and", () => {
    const { where, rejected } = analyzeWhereClause(
      {
        status: { equals: "live" },
        staus: { equals: "live" },
        notes: { contains: "x" },
        or: [{ title: { equals: "One" } }, { titel: { equals: "One" } }],
      } as any,
      fields,
    );
    expect(Object.keys(where).sort()).toEqual(["OR", "status"]);
    expect(rejected).toEqual(
      expect.arrayContaining([
        { field: "staus", reason: "unknown" },
        { field: "notes", reason: "not-filterable" },
        { field: "titel", reason: "unknown" },
      ]),
    );
  });

  it("accepts system fields and nested paths without complaint", () => {
    const { rejected } = analyzeWhereClause(
      { id: { in: ["1"] }, createdAt: { gt: "2020-01-01" } } as any,
      fields,
    );
    expect(rejected).toEqual([]);
  });

  it("describes what was rejected in one sentence", () => {
    expect(
      describeRejectedWhere([
        { field: "staus", reason: "unknown" },
        { field: "notes", reason: "not-filterable" },
      ]),
    ).toBe('Cannot filter on "staus" (no such field) or "notes" (not filterable).');
  });
});

describe("list requests with an unusable filter field", () => {
  it("answers 400 naming the typo'd field instead of returning every document", async () => {
    const app = await createApp();
    const res = await app.request("/api/collections/pages?where[staus][equals]=live");
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: true,
      code: "INVALID_WHERE",
      fields: ["staus"],
      message: expect.stringContaining('"staus"'),
    });
  });

  it("answers 400 for a field that is not filterable, and for one inside or", async () => {
    const app = await createApp();
    expect((await app.request("/api/collections/pages?where[notes][contains]=x")).status).toBe(400);
    expect(
      (
        await app.request(
          "/api/collections/pages?where[or][0][title][equals]=One&where[or][1][titel][equals]=Two",
        )
      ).status,
    ).toBe(400);
  });

  it("still filters when every field is valid", async () => {
    const app = await createApp();
    const res = await app.request("/api/collections/pages?where[status][equals]=live");
    expect(res.status).toBe(200);
    expect((await res.json()).docs.map((d: any) => d.id)).toEqual(["1"]);
  });

  it("with strictFilters: false drops the condition and says so in a header", async () => {
    const app = await createApp({ strictFilters: false });
    const res = await app.request(
      "/api/collections/pages?where[status][equals]=live&where[staus][equals]=x",
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("x-dyrected-ignored-filters")).toBe("staus");
    // The valid half of the filter still applies.
    expect((await res.json()).docs.map((d: any) => d.id)).toEqual(["1"]);
  });
});

describe("aggregate requests with an unusable filter field", () => {
  const post = (app: any, body: unknown) =>
    app.request("/api/collections/pages/aggregate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  it("answers 400 rather than counting every document", async () => {
    const app = await createApp();
    const res = await post(app, {
      live: { count: "*", where: { staus: { equals: "live" } } },
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      code: "INVALID_WHERE",
      fields: ["staus"],
    });
  });

  it("accepts a valid per-aggregate filter", async () => {
    const app = await createApp();
    const res = await post(app, {
      live: { count: "*", where: { status: { equals: "live" } } },
    });
    expect(res.status).toBe(200);
  });
});
