import { describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineCollection, defineConfig } from "../index.js";
import { signCollectionToken } from "../auth/token.js";
import { isSiteAuthorized } from "../utils/tenant.js";
import { InMemoryAdapter } from "./mocks.js";

process.env.DYRECTED_JWT_SECRET = "my-test-secret-that-is-at-least-32-chars-long";

const strict = { requireAssignment: true, unrestrictedRoles: ["superadmin"] };

describe("isSiteAuthorized with a site access policy", () => {
  const unassigned = { sub: "u1", role: "editor" };
  const root = { sub: "u2", role: "superadmin" };
  const assigned = { sub: "u3", role: "editor", allowedSites: ["brand-us"] };

  it("keeps the old behaviour without a policy: no site list means every site", () => {
    expect(isSiteAuthorized(unassigned, null, "brand-eu")).toBe(true);
    expect(isSiteAuthorized(unassigned, null, "brand-eu", {})).toBe(true);
    expect(isSiteAuthorized(unassigned, null, "brand-eu", { requireAssignment: false })).toBe(true);
  });

  it("refuses a user with no site list when assignment is required", () => {
    expect(isSiteAuthorized(unassigned, null, "brand-eu", strict)).toBe(false);
  });

  it("lets an unrestricted role through, by role or roles", () => {
    expect(isSiteAuthorized(root, null, "brand-eu", strict)).toBe(true);
    expect(isSiteAuthorized({ sub: "u4", roles: ["editor", "superadmin"] }, null, "brand-eu", strict)).toBe(true);
  });

  it("refuses everyone when assignment is required and no role is exempt", () => {
    expect(isSiteAuthorized(root, null, "brand-eu", { requireAssignment: true })).toBe(false);
  });

  it("checks a user who has a site list against it, policy or not", () => {
    expect(isSiteAuthorized(assigned, null, "brand-us", strict)).toBe(true);
    expect(isSiteAuthorized(assigned, null, "brand-eu", strict)).toBe(false);
    expect(isSiteAuthorized(assigned, null, "brand-eu")).toBe(false);
  });

  it("reads a site list and roles from the token payload when there is no user record", () => {
    expect(isSiteAuthorized(null, { sub: "u5", allowedSites: ["brand-us"] }, "brand-us", strict)).toBe(true);
    expect(isSiteAuthorized(null, { sub: "u5", role: "editor" }, "brand-us", strict)).toBe(false);
  });
});

describe("site access on the REST API", () => {
  async function setup(projectAssignment?: { requireAssignment?: boolean; unrestrictedRoles?: string[] }) {
    const db = new InMemoryAdapter();
    db.seed("users", [
      { id: "u1", email: "nobody@test.test", role: "editor" },
      { id: "u2", email: "root@test.test", role: "superadmin" },
      { id: "u3", email: "us@test.test", role: "editor", allowedSites: ["brand-us"] },
    ]);
    db.seed("faqs", [{ id: "f1", question: "Shared across sites" }]);

    const app = await createDyrectedApp(
      defineConfig({
        db,
        projectAssignment,
        collections: [
          defineCollection({
            slug: "users",
            auth: true,
            fields: [
              { name: "email", type: "email" },
              { name: "role", type: "text" },
              { name: "allowedSites", type: "json" },
            ],
          }),
          // A shared collection (no siteId) exists on every site, so a 200 here
          // means the request was authorised for the site it named.
          defineCollection({ slug: "faqs", fields: [{ name: "question", type: "text" }] }),
        ],
        globals: [],
      } as any),
    );

    const as = async (sub: string, email: string, site?: string) => ({
      Authorization: `Bearer ${await signCollectionToken({ sub, email, collection: "users" })}`,
      ...(site ? { "X-Site-Id": site } : {}),
    });
    const list = (headers: Record<string, string>) => app.request("/api/collections/faqs", { headers });

    return {
      list,
      nobody: (site?: string) => as("u1", "nobody@test.test", site),
      root: (site?: string) => as("u2", "root@test.test", site),
      us: (site?: string) => as("u3", "us@test.test", site),
    };
  }

  it("by default, lets a user with no site list reach any site", async () => {
    const t = await setup();
    expect((await t.list(await t.nobody("brand-us"))).status).toBe(200);
    expect((await t.list(await t.nobody("brand-eu"))).status).toBe(200);
  });

  it("refuses a user with no site list when assignment is required", async () => {
    const t = await setup(strict);
    const res = await t.list(await t.nobody("brand-us"));
    expect(res.status).toBe(403);
    expect((await res.json()).message).toContain("no sites assigned");
  });

  it("still lets an unrestricted role reach any site", async () => {
    const t = await setup(strict);
    expect((await t.list(await t.root("brand-us"))).status).toBe(200);
    expect((await t.list(await t.root("brand-eu"))).status).toBe(200);
  });

  it("still scopes a user who has a site list", async () => {
    const t = await setup(strict);
    expect((await t.list(await t.us("brand-us"))).status).toBe(200);
    expect((await t.list(await t.us("brand-eu"))).status).toBe(403);
  });

  it("does not block the implicit default site, so single-site apps keep working", async () => {
    const t = await setup(strict);
    expect((await t.list(await t.nobody())).status).toBeLessThan(500);
    expect((await t.list(await t.nobody())).status).not.toBe(403);
  });

  it("enforces the project assignment through X-Project-Id the same as X-Site-Id", async () => {
    const t = await setup(strict);
    const auth = (await t.nobody()).Authorization;
    expect((await t.list({ Authorization: auth, "X-Project-Id": "brand-us" })).status).toBe(403);
    expect((await t.list({ Authorization: auth, "X-Site-Id": "brand-us" })).status).toBe(403);
    const us = (await t.us()).Authorization;
    expect((await t.list({ Authorization: us, "X-Project-Id": "brand-eu" })).status).toBe(403);
  });

  it("leaves anonymous requests to the collection's access rules", async () => {
    const t = await setup(strict);
    const res = await t.list({ "X-Site-Id": "brand-us" });
    expect(res.status).not.toBe(403);
  });
});

describe("site access on the audit view", () => {
  async function setup(projectAssignment?: { requireAssignment?: boolean; unrestrictedRoles?: string[] }) {
    const db = new InMemoryAdapter();
    db.seed("users", [
      { id: "u1", email: "nobody@test.test", role: "editor" },
      { id: "u2", email: "root@test.test", role: "superadmin" },
      { id: "u3", email: "us@test.test", role: "editor", allowedSites: ["brand-us"] },
    ]);
    const fetched: string[] = [];
    const app = await createDyrectedApp(
      defineConfig({
        db,
        projectAssignment,
        // Each site brings its own audited collection, like a multi-site app that
        // stores its schema in the database.
        onSchemaFetch: async (siteId: string) => {
          fetched.push(siteId);
          return {
            collections: [
              defineCollection({ slug: `${siteId}-posts`, audit: true, fields: [{ name: "title", type: "text" }] }),
            ],
          };
        },
        collections: [
          defineCollection({
            slug: "users",
            auth: true,
            fields: [
              { name: "email", type: "email" },
              { name: "role", type: "text" },
              { name: "allowedSites", type: "json" },
            ],
          }),
        ],
        globals: [],
      } as any),
    );

    const as = async (sub: string, email: string, site: string) => ({
      Authorization: `Bearer ${await signCollectionToken({ sub, email, collection: "users" })}`,
      "X-Site-Id": site,
    });
    return {
      fetched,
      audit: (headers: Record<string, string>) => app.request("/api/audit", { headers }),
      nobody: (site: string) => as("u1", "nobody@test.test", site),
      root: (site: string) => as("u2", "root@test.test", site),
      us: (site: string) => as("u3", "us@test.test", site),
    };
  }

  it("does not load another site's schema for a user restricted to one site", async () => {
    const t = await setup();
    const res = await t.audit(await t.us("brand-eu"));
    expect(res.status).toBe(403);
    expect(t.fetched).not.toContain("brand-eu");
  });

  it("loads the schema for a site the user belongs to", async () => {
    const t = await setup();
    const res = await t.audit(await t.us("brand-us"));
    expect(res.status).toBe(200);
    expect(t.fetched).toContain("brand-us");
  });

  it("refuses a user with no site list when assignment is required, without loading the schema", async () => {
    const t = await setup(strict);
    const res = await t.audit(await t.nobody("brand-eu"));
    expect(res.status).toBe(403);
    expect(t.fetched).not.toContain("brand-eu");
  });

  it("still lets an unrestricted role view any site", async () => {
    const t = await setup(strict);
    const res = await t.audit(await t.root("brand-eu"));
    expect(res.status).toBe(200);
    expect(t.fetched).toContain("brand-eu");
  });
});
