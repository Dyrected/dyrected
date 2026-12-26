import { describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineConfig } from "../index.js";
import { InMemoryAdapter } from "./mocks.js";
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
});
