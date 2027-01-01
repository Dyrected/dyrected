import { describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { InMemoryAdapter } from "../conformance/memory-adapter.js";

/** Collections a host fetches per request, as every collection on Cloud is, answer on the catch-all route. */
async function hosted(access: Record<string, unknown> = { read: () => true }) {
  const db = new InMemoryAdapter();
  db.aggregate = async ({ collection }) => ({ total: (await db.find({ collection })).total });
  await db.create({ collection: "assessments", data: { score: 1 } });
  const app = await createDyrectedApp({
    db,
    collections: [],
    globals: [],
    onSchemaFetch: async () => ({ collections: [{ slug: "assessments", fields: [{ name: "score", type: "number" }], access }] }),
  } as any);
  return (body: unknown) =>
    app.request("/api/collections/assessments/aggregate", {
      method: "POST",
      headers: { "content-type": "application/json", "x-project-id": "acme" },
      body: JSON.stringify(body),
    });
}

describe("aggregate on a host's collections", () => {
  it("counts them, as find does", async () => {
    const aggregate = await hosted();
    const res = await aggregate({ total: { count: "*" } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ total: 1 });
  });

  it("refuses someone who cannot read the collection", async () => {
    const aggregate = await hosted({ read: () => false });
    expect([401, 403]).toContain((await aggregate({ total: { count: "*" } })).status);
  });
});
