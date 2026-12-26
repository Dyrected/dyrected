import { describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineConfig } from "../index.js";
import { InMemoryAdapter } from "./mocks.js";
import { simplePublishingWorkflow } from "../workflows.js";
import type { CollectionConfig, GlobalConfig } from "../types/index.js";

/** Projects loaded per request (`onSchemaFetch`), as on a multi-tenant host, which declare no `media` collection. */
describe("images on dynamic collections and globals", () => {
  const pages: CollectionConfig = { slug: "pages", access: { read: true }, fields: [{ name: "hero", type: "image", relationTo: "media" }] };
  const settings: GlobalConfig = { slug: "settings", access: { read: "true" }, fields: [{ name: "logo", type: "image", relationTo: "media" }] };

  it.each(["collections/pages/p1", "collections/pages", "globals/settings"])("fills in the image on %s", async (path) => {
    const db = new InMemoryAdapter();
    db.seed("media", [{ id: "m1", url: "https://cdn.example.com/a.png" }]);
    db.seed("pages", [{ id: "p1", hero: "m1" }]);
    await db.updateGlobal({ slug: "settings", data: { logo: "m1" } });
    const app = await createDyrectedApp(
      defineConfig({ db, collections: [], globals: [], onSchemaFetch: async () => ({ collections: [pages], globals: [settings] }) }),
    );

    const response = await app.request(`http://localhost/api/${path}?depth=1`, { headers: { "X-Site-Id": "site-1" } });
    const body = (await response.json()) as any;
    const doc = body.docs ? body.docs[0] : body;

    expect(doc.hero ?? doc.logo).toMatchObject({ url: "https://cdn.example.com/a.png" });
  });

  const related: CollectionConfig[] = [
    { slug: "pages", access: { read: true }, fields: [{ name: "post", type: "relationship", relationTo: "posts" }, { name: "body", type: "blocks", blockReferences: ["cta"] } as any] },
    { slug: "posts", access: { read: true }, workflow: simplePublishingWorkflow(), fields: [{ name: "title", type: "text" }] },
  ];

  async function createRelatedApp() {
    const db = new InMemoryAdapter();
    db.seed("posts", [{ id: "d1", title: "SECRET DRAFT", __workflow: { state: "draft", revision: 1 } }]);
    db.seed("pages", [{ id: "p1", post: "d1" }]);
    return createDyrectedApp(
      defineConfig({
        db,
        collections: [],
        globals: [],
        onSchemaFetch: async () => ({ collections: related, globals: [], blocks: [{ slug: "cta", fields: [{ name: "label", type: "text" }] }] }),
      }),
    );
  }

  it("does not show a signed-out reader a related draft", async () => {
    const app = await createRelatedApp();
    const response = await app.request("http://localhost/api/collections/pages/p1?depth=1", { headers: { "X-Site-Id": "site-1" } });

    expect(await response.text()).not.toContain("SECRET DRAFT");
  });

  it("fills in placeholders for a project that reuses blocks", async () => {
    const app = await createRelatedApp();
    const response = await app.request("http://localhost/api/collections/pages/p1?interpolate=true", { headers: { "X-Site-Id": "site-1" } });

    expect(response.status).toBe(200);
  });

  it("hides drafts for a project whose schema only says `drafts: true`", async () => {
    const db = new InMemoryAdapter();
    db.seed("notes", [{ id: "n1", title: "SECRET DRAFT", __workflow: { state: "draft", revision: 1 } }]);
    const notes: CollectionConfig = { slug: "notes", access: { read: true }, drafts: true, fields: [{ name: "title", type: "text" }] };
    const app = await createDyrectedApp(
      defineConfig({ db, collections: [], globals: [], onSchemaFetch: async () => ({ collections: [notes], globals: [] }) }),
    );

    for (const path of ["notes/n1", "notes"]) {
      const response = await app.request(`http://localhost/api/collections/${path}`, { headers: { "X-Site-Id": "site-1" } });
      expect(await response.text()).not.toContain("SECRET DRAFT");
    }
  });
});
