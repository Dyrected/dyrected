import { describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineCollection, defineConfig, defineGlobal } from "../index.js";
import { resolveProjectId } from "../utils/tenant.js";
import { InMemoryAdapter } from "./mocks.js";

process.env.DYRECTED_JWT_SECRET = "my-test-secret-that-is-at-least-32-chars-long";

describe("resolveProjectId", () => {
  it("reads projectId, falling back to its alias siteId", () => {
    expect(resolveProjectId({ projectId: "acme" })).toBe("acme");
    expect(resolveProjectId({ siteId: "legacy" })).toBe("legacy");
  });

  it("prefers projectId when both are set", () => {
    expect(resolveProjectId({ projectId: "new", siteId: "old" })).toBe("new");
  });

  it("returns undefined for a shared item with neither", () => {
    expect(resolveProjectId({})).toBeUndefined();
  });
});

describe("projectId on collections and globals", () => {
  async function setup() {
    const db = new InMemoryAdapter();
    db.seed("pages", [{ id: "p1", title: "Acme only" }]);
    db.seed("notes", [{ id: "n1", title: "Legacy alias" }]);
    const app = await createDyrectedApp(
      defineConfig({
        db,
        // The schema list is private to signed-out callers by default. This suite checks
        // how it is filtered by project, so it opts in to the public schema.
        exposeSchemaPublicly: true,
        collections: [
          defineCollection({
            slug: "pages",
            projectId: "acme",
            access: { read: () => true },
            fields: [{ name: "title", type: "text" }],
          }),
          defineCollection({
            slug: "notes",
            siteId: "acme",
            access: { read: () => true },
            fields: [{ name: "title", type: "text" }],
          }),
          defineCollection({
            slug: "shared-faqs",
            shared: true,
            projectId: "acme",
            access: { read: () => true },
            fields: [{ name: "question", type: "text" }],
          }),
        ],
        globals: [
          defineGlobal({
            slug: "banner",
            projectId: "acme",
            access: { read: () => true },
            fields: [{ name: "text", type: "text" }],
          }),
        ],
      } as any),
    );
    const get = (path: string, headers: Record<string, string> = {}) => app.request(path, { headers });
    return { get };
  }

  it("serves a projectId collection to the matching project, under either header", async () => {
    const t = await setup();
    expect((await t.get("/api/collections/pages", { "X-Project-Id": "acme" })).status).toBe(200);
    expect((await t.get("/api/collections/pages", { "X-Site-Id": "acme" })).status).toBe(200);
  });

  it("hides a projectId collection from other projects and from requests naming none", async () => {
    const t = await setup();
    expect((await t.get("/api/collections/pages", { "X-Project-Id": "globex" })).status).toBe(404);
    expect((await t.get("/api/collections/pages")).status).toBe(404);
  });

  it("still honours the siteId alias", async () => {
    const t = await setup();
    expect((await t.get("/api/collections/notes", { "X-Project-Id": "acme" })).status).toBe(200);
    expect((await t.get("/api/collections/notes", { "X-Project-Id": "globex" })).status).toBe(404);
  });

  it("keeps a shared collection reachable from every project", async () => {
    const t = await setup();
    expect((await t.get("/api/collections/shared-faqs", { "X-Project-Id": "globex" })).status).toBe(200);
  });

  it("applies the same rule to globals", async () => {
    const t = await setup();
    expect((await t.get("/api/globals/banner", { "X-Project-Id": "acme" })).status).toBeLessThan(400);
    expect((await t.get("/api/globals/banner", { "X-Project-Id": "globex" })).status).toBe(404);
  });

  it("lists only the schema the project may see, with both names for the project", async () => {
    const t = await setup();
    const res = await t.get("/api/schemas", { "X-Project-Id": "acme" });
    expect(res.status).toBe(200);
    const body = await res.json();
    const pages = body.collections.find((c: any) => c.slug === "pages");
    expect(pages).toMatchObject({ projectId: "acme", siteId: "acme" });
    const notes = body.collections.find((c: any) => c.slug === "notes");
    expect(notes).toMatchObject({ projectId: "acme", siteId: "acme" });

    const other = await (await t.get("/api/schemas", { "X-Project-Id": "globex" })).json();
    expect(other.collections.map((c: any) => c.slug)).not.toContain("pages");
    expect(other.collections.map((c: any) => c.slug)).not.toContain("notes");
  });
});
