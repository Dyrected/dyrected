import { describe, expect, it } from "vitest";
import { createDyrectedApp } from "../core/src/app.js";
import { signCollectionToken } from "../core/src/auth/token.js";
import { defineCollection, defineConfig } from "../core/src/index.js";
import type { DatabaseAdapter } from "@dyrected/core";

process.env.DYRECTED_JWT_SECRET ||= "my-test-secret-that-is-at-least-32-chars-long";

/**
 * End-to-end isolation suite for row-level multi-tenancy.
 *
 * It boots the real app on a real database adapter and drives it over HTTP as
 * two tenants, a superadmin, a user with no tenant and an anonymous caller. It
 * checks the HTTP answer *and* the database afterwards, because a refused write
 * that still changed a row is the failure that matters.
 *
 * The app follows the documented row-level pattern: a hidden `tenantId` field,
 * `admin.multiTenant` to stamp and guard it on writes, and an `access` rule on
 * every collection that limits reads, updates and deletes to the caller's tenant.
 */
export function runMultiTenantE2E(
  name: string,
  createAdapter: () => DatabaseAdapter | Promise<DatabaseAdapter>,
  options: { skip?: boolean } = {},
) {
  const suite = options.skip ? describe.skip : describe;

  suite(`${name} multi-tenant isolation (end to end)`, () => {
    type Caller = "alice" | "gus" | "root" | "nina" | "anon";

    const tenantRule = ({ user }: { user?: Record<string, any> | null }) => {
      if (!user) return false;
      if (user.role === "superadmin") return true;
      return user.tenantId ? { tenantId: { equals: user.tenantId } } : false;
    };
    const access = {
      read: tenantRule,
      update: tenantRule,
      delete: tenantRule,
      create: ({ user }: { user?: unknown }) => Boolean(user),
    };

    const people: Record<Exclude<Caller, "anon">, Record<string, unknown>> = {
      alice: { id: "u-alice", email: "alice@acme.test", role: "editor", tenantId: "acme" },
      gus: { id: "u-gus", email: "gus@globex.test", role: "editor", tenantId: "globex" },
      root: { id: "u-root", email: "root@platform.test", role: "superadmin" },
      // An editor whose record has no tenant, as if the field was never filled in.
      nina: { id: "u-nina", email: "nina@nowhere.test", role: "editor" },
    };

    async function setup(options: { trash?: boolean } = {}) {
      // Turning the trash off makes a delete a plain, immediate removal, so the
      // delete tests can assert the record is really gone on every adapter.
      const trash = options.trash === false ? { trash: false } : {};
      const db = await createAdapter();
      const app = await createDyrectedApp(
        defineConfig({
          db,
          admin: {
            multiTenant: { tenantField: "tenantId", userTenantField: "tenantId", crossTenantRoles: ["superadmin"] },
          },
          collections: [
            defineCollection({
              slug: "users",
              auth: true,
              fields: [
                { name: "email", type: "email" },
                { name: "role", type: "text" },
                { name: "tenantId", type: "text" },
              ],
            }),
            defineCollection({
              slug: "projects",
              ...trash,
              access,
              fields: [
                { name: "name", type: "text" },
                { name: "budget", type: "number" },
                { name: "tenantId", type: "text" },
              ],
            }),
            defineCollection({
              slug: "tasks",
              ...trash,
              access,
              fields: [
                { name: "title", type: "text" },
                { name: "project", type: "relationship", relationTo: "projects" },
                { name: "tenantId", type: "text" },
              ],
            }),
          ],
          globals: [],
        } as any),
      );

      // SQLite starts empty every time, but a shared server database keeps rows
      // between tests and runs, so start each test from a clean slate.
      for (const collection of ["users", "projects", "tasks", "__trash"]) {
        const existing = await db.find({ collection, limit: 1000 });
        for (const row of existing.docs as any[]) {
          if (collection === "__trash" && !["projects", "tasks"].includes(row.collection)) continue;
          await db.delete({ collection, id: row.id });
        }
      }

      for (const person of Object.values(people)) {
        await db.create({ collection: "users", data: { ...person } });
      }

      const headers = async (who: Caller, extra: Record<string, string> = {}) => ({
        "Content-Type": "application/json",
        ...(who === "anon"
          ? {}
          : {
              Authorization: `Bearer ${await signCollectionToken({
                sub: people[who].id as string,
                email: people[who].email as string,
                collection: "users",
              })}`,
            }),
        ...extra,
      });

      const call = async (who: Caller, method: string, path: string, body?: unknown, extra: Record<string, string> = {}) => {
        const res = await app.request(path, {
          method,
          headers: await headers(who, extra),
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        const text = await res.text();
        let json: any = null;
        try {
          json = text ? JSON.parse(text) : null;
        } catch {
          /* not JSON */
        }
        return { status: res.status, json, text };
      };

      const create = async (who: Caller, slug: string, data: Record<string, unknown>) => {
        const res = await call(who, "POST", `/api/collections/${slug}`, data);
        expect(res.status, `${who} creating ${slug}: ${res.text}`).toBeLessThan(300);
        return res.json as { id: string; [key: string]: unknown };
      };

      // Seed through the API so every row is stamped the way production stamps it.
      const acme1 = await create("alice", "projects", { name: "Acme Website", budget: 100 });
      const acme2 = await create("alice", "projects", { name: "Acme Mobile", budget: 200 });
      const acme3 = await create("alice", "projects", { name: "Acme Data", budget: 300 });
      const globex1 = await create("gus", "projects", { name: "Globex Rollout", budget: 1000 });
      const globex2 = await create("gus", "projects", { name: "Globex Audit", budget: 2000 });

      const aliceTask = await create("alice", "tasks", { title: "Acme own task", project: acme1.id });
      // A task that points at another tenant's project, as bad or stale data would.
      const crossTask = await create("alice", "tasks", { title: "Acme task on a Globex project", project: globex1.id });

      const rows = async (collection: string) => (await db.find({ collection, limit: 100 })).docs as any[];
      const names = (res: { json: any }) => (res.json?.docs ?? []).map((d: any) => d.name ?? d.title).sort();

      return { db, call, create, rows, names, acme1, acme2, acme3, globex1, globex2, aliceTask, crossTask };
    }

    describe("reads", () => {
      it("lists only the caller's own tenant, with a matching total", async () => {
        const t = await setup();
        const alice = await t.call("alice", "GET", "/api/collections/projects");
        expect(alice.status).toBe(200);
        expect(t.names(alice)).toEqual(["Acme Data", "Acme Mobile", "Acme Website"]);
        expect(alice.json.total).toBe(3);

        const gus = await t.call("gus", "GET", "/api/collections/projects");
        expect(t.names(gus)).toEqual(["Globex Audit", "Globex Rollout"]);
        expect(gus.json.total).toBe(2);
      });

      it("lets a cross-tenant role see every tenant", async () => {
        const t = await setup();
        const root = await t.call("root", "GET", "/api/collections/projects");
        expect(root.json.total).toBe(5);
      });

      it("cannot be widened by filtering on the tenant field", async () => {
        const t = await setup();
        const where = (clause: unknown) => `/api/collections/projects?where=${encodeURIComponent(JSON.stringify(clause))}`;

        const byEquals = await t.call("alice", "GET", where({ tenantId: { equals: "globex" } }));
        expect(byEquals.status).toBe(200);
        expect(byEquals.json.total).toBe(0);

        const byIn = await t.call("alice", "GET", where({ tenantId: { in: ["globex", "acme"] } }));
        expect(t.names(byIn)).toEqual(["Acme Data", "Acme Mobile", "Acme Website"]);

        const byNot = await t.call("alice", "GET", where({ tenantId: { not_equals: "acme" } }));
        expect(byNot.json.total).toBe(0);

        const byOr = await t.call("alice", "GET", where({ OR: [{ tenantId: { equals: "globex" } }, { name: { contains: "Globex" } }] }));
        expect(byOr.json.total).toBe(0);
        expect(byOr.text).not.toContain("Globex");
      });

      it("pages through only the caller's own tenant", async () => {
        const t = await setup();
        const first = await t.call("alice", "GET", "/api/collections/projects?limit=2&page=1&sort=name");
        const second = await t.call("alice", "GET", "/api/collections/projects?limit=2&page=2&sort=name");
        expect(first.json.total).toBe(3);
        expect(t.names(first)).toEqual(["Acme Data", "Acme Mobile"]);
        expect(t.names(second)).toEqual(["Acme Website"]);
        expect(second.json.hasNextPage).toBe(false);
      });

      it("does not return another tenant's record by id, or leak its contents", async () => {
        const t = await setup();
        const res = await t.call("alice", "GET", `/api/collections/projects/${t.globex1.id}`);
        expect(res.status).toBeGreaterThanOrEqual(403);
        expect(res.status).toBeLessThanOrEqual(404);
        expect(res.text).not.toContain("Globex Rollout");

        const own = await t.call("alice", "GET", `/api/collections/projects/${t.acme1.id}`);
        expect(own.status).toBe(200);
        expect(own.json.name).toBe("Acme Website");
      });

      it("aggregates only the caller's own tenant", async () => {
        const t = await setup();
        const alice = await t.call("alice", "POST", "/api/collections/projects/aggregate", {
          total: { count: "*" },
          budget: { sum: "budget", cast: "number" },
        });
        expect(alice.status).toBe(200);
        expect(JSON.stringify(alice.json)).toContain("3");
        expect(JSON.stringify(alice.json)).toContain("600");
        expect(JSON.stringify(alice.json)).not.toContain("3600");

        const root = await t.call("root", "POST", "/api/collections/projects/aggregate", {
          total: { count: "*" },
          budget: { sum: "budget", cast: "number" },
        });
        expect(JSON.stringify(root.json)).toContain("3600");
      });

      it("does not populate a related record from another tenant", async () => {
        const t = await setup();
        const list = await t.call("alice", "GET", "/api/collections/tasks?depth=1");
        expect(list.status).toBe(200);
        const own = list.json.docs.find((d: any) => d.title === "Acme own task");
        const crossed = list.json.docs.find((d: any) => d.title === "Acme task on a Globex project");
        expect(own.project).toMatchObject({ name: "Acme Website" });
        // The other tenant's record stays as its stored ID: nothing else about it is revealed.
        expect(crossed.project).toBe(t.globex1.id);
        expect(list.text).not.toContain("Globex Rollout");

        const one = await t.call("alice", "GET", `/api/collections/tasks/${t.crossTask.id}?depth=1`);
        expect(one.text).not.toContain("Globex Rollout");
      });

      it("shows an anonymous caller nothing", async () => {
        const t = await setup();
        const res = await t.call("anon", "GET", "/api/collections/projects");
        const leaked = res.status === 200 ? res.json.total : 0;
        expect(leaked).toBe(0);
        expect(res.text).not.toContain("Acme");
        expect(res.text).not.toContain("Globex");
      });

      it("shows a user with no tenant nothing, instead of everything", async () => {
        const t = await setup();
        const res = await t.call("nina", "GET", "/api/collections/projects");
        const seen = res.status === 200 ? res.json.total : 0;
        expect(seen).toBe(0);
      });
    });

    describe("creates", () => {
      it("stamps the caller's tenant in the database", async () => {
        const t = await setup();
        const made = await t.create("alice", "projects", { name: "Acme New" });
        expect(made.tenantId).toBe("acme");
        const row = (await t.rows("projects")).find((r) => r.id === made.id);
        expect(row.tenantId).toBe("acme");
      });

      it("refuses a create for another tenant and writes nothing", async () => {
        const t = await setup();
        const before = (await t.rows("projects")).length;
        const res = await t.call("alice", "POST", "/api/collections/projects", { name: "Smuggled", tenantId: "globex" });
        expect(res.status).toBe(403);
        expect((await t.rows("projects")).length).toBe(before);
      });

      it("refuses a create from a user with no tenant and writes nothing", async () => {
        const t = await setup();
        const before = (await t.rows("projects")).length;
        const res = await t.call("nina", "POST", "/api/collections/projects", { name: "Orphan" });
        expect(res.status).toBe(403);
        expect((await t.rows("projects")).length).toBe(before);
      });

      it("makes a cross-tenant role pick a tenant, then stamps it", async () => {
        const t = await setup();
        const before = (await t.rows("projects")).length;
        const none = await t.call("root", "POST", "/api/collections/projects", { name: "Nowhere" });
        expect(none.status).toBe(400);
        expect((await t.rows("projects")).length).toBe(before);

        const picked = await t.call("root", "POST", "/api/collections/projects", { name: "Into Globex" }, { "X-Tenant-Id": "globex" });
        expect(picked.status).toBeLessThan(300);
        expect(picked.json.tenantId).toBe("globex");
        const gus = await t.call("gus", "GET", "/api/collections/projects");
        expect(t.names(gus)).toContain("Into Globex");
        const alice = await t.call("alice", "GET", "/api/collections/projects");
        expect(t.names(alice)).not.toContain("Into Globex");
      });

      it("stamps records created through a relationship-bearing collection too", async () => {
        const t = await setup();
        const task = await t.create("gus", "tasks", { title: "Globex task", project: t.globex2.id });
        expect(task.tenantId).toBe("globex");
      });
    });

    describe("updates", () => {
      it("lets a caller edit their own tenant's record", async () => {
        const t = await setup();
        const res = await t.call("alice", "PATCH", `/api/collections/projects/${t.acme1.id}`, { name: "Acme Renamed" });
        expect(res.status).toBe(200);
        expect((await t.rows("projects")).find((r) => r.id === t.acme1.id).name).toBe("Acme Renamed");
      });

      it("refuses an edit to another tenant's record and leaves it unchanged", async () => {
        const t = await setup();
        const res = await t.call("alice", "PATCH", `/api/collections/projects/${t.globex1.id}`, { name: "Hijacked" });
        expect(res.status).toBeGreaterThanOrEqual(403);
        expect(res.status).toBeLessThanOrEqual(404);
        const row = (await t.rows("projects")).find((r) => r.id === t.globex1.id);
        expect(row.name).toBe("Globex Rollout");
        expect(row.tenantId).toBe("globex");
      });

      it("refuses moving a record to another tenant and leaves it in place", async () => {
        const t = await setup();
        const res = await t.call("alice", "PATCH", `/api/collections/projects/${t.acme2.id}`, { tenantId: "globex" });
        expect(res.status).toBe(403);
        expect((await t.rows("projects")).find((r) => r.id === t.acme2.id).tenantId).toBe("acme");
        const gus = await t.call("gus", "GET", "/api/collections/projects");
        expect(t.names(gus)).not.toContain("Acme Mobile");
      });

      it("lets a cross-tenant role move a record between tenants", async () => {
        const t = await setup();
        const res = await t.call("root", "PATCH", `/api/collections/projects/${t.acme2.id}`, { tenantId: "globex" });
        expect(res.status).toBe(200);
        expect((await t.rows("projects")).find((r) => r.id === t.acme2.id).tenantId).toBe("globex");
      });

      it("does not let an edit that echoes the tenant change anything", async () => {
        const t = await setup();
        const res = await t.call("alice", "PATCH", `/api/collections/projects/${t.acme3.id}`, { name: "Echo", tenantId: "acme" });
        expect(res.status).toBe(200);
        expect((await t.rows("projects")).find((r) => r.id === t.acme3.id).tenantId).toBe("acme");
      });
    });

    describe("deletes", () => {
      it("deletes the caller's own record", async () => {
        const t = await setup({ trash: false });
        const res = await t.call("alice", "DELETE", `/api/collections/projects/${t.acme3.id}`);
        expect(res.status).toBeLessThan(300);
        expect((await t.rows("projects")).some((r) => r.id === t.acme3.id)).toBe(false);
      });

      it("refuses to delete another tenant's record and leaves it in the database", async () => {
        const t = await setup({ trash: false });
        const res = await t.call("alice", "DELETE", `/api/collections/projects/${t.globex1.id}`);
        expect(res.status).toBeGreaterThanOrEqual(403);
        expect(res.status).toBeLessThanOrEqual(404);
        expect((await t.rows("projects")).some((r) => r.id === t.globex1.id)).toBe(true);
      });

      it("deletes only the caller's own records in a delete-many", async () => {
        const t = await setup({ trash: false });
        await t.call("alice", "DELETE", "/api/collections/projects/delete-many", { ids: [t.acme1.id, t.globex1.id, t.globex2.id] });
        const left = (await t.rows("projects")).map((r) => r.id);
        expect(left).not.toContain(t.acme1.id);
        expect(left).toContain(t.globex1.id);
        expect(left).toContain(t.globex2.id);
        const gus = await t.call("gus", "GET", "/api/collections/projects");
        expect(gus.json.total).toBe(2);
      });
    });

    // An approved AI proposal is a write like any other, so it must obey the same
    // tenant rules. These drive the real approve endpoint with proposals stored in
    // the database, the way the assistant leaves them for a person to confirm.
    describe("AI proposals", () => {
      const seedAction = async (t: Awaited<ReturnType<typeof setup>>, action: Record<string, unknown>) => {
        const id = `act-${Math.random().toString(36).slice(2, 10)}`;
        await t.db.create({
          collection: "_dyrected_ai_actions",
          data: {
            id,
            projectId: "default",
            summary: "Proposed by the assistant",
            status: "pending",
            expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            createdAt: new Date().toISOString(),
            ...action,
          },
        });
        return id;
      };
      const approve = (t: Awaited<ReturnType<typeof setup>>, who: Caller, id: string, extra: Record<string, string> = {}) =>
        t.call(who, "POST", `/api/ai/actions/${id}/execute`, undefined, extra);
      const snapshotOf = (row: Record<string, unknown>) => ({ ...row });

      it("stamps the approver's tenant on a proposed create", async () => {
        const t = await setup();
        const id = await seedAction(t, { type: "createDocument", targetCollection: "projects", proposedData: { name: "AI Project" } });
        const res = await approve(t, "alice", id);
        expect(res.status, res.text).toBe(200);
        const row = (await t.rows("projects")).find((r) => r.name === "AI Project");
        expect(row?.tenantId).toBe("acme");
      });

      it("refuses a proposed create for another tenant and writes nothing", async () => {
        const t = await setup();
        const before = (await t.rows("projects")).length;
        const id = await seedAction(t, {
          type: "createDocument",
          targetCollection: "projects",
          proposedData: { name: "AI Smuggled", tenantId: "globex" },
        });
        const res = await approve(t, "alice", id);
        expect(res.status).toBe(403);
        expect((await t.rows("projects")).length).toBe(before);
        // The proposal stays pending so the right person can still decide on it.
        expect((await t.db.findOne({ collection: "_dyrected_ai_actions", id }))?.status).toBe("pending");
      });

      it("refuses a proposal that moves a record to another tenant", async () => {
        const t = await setup();
        const own = (await t.rows("projects")).find((r) => r.id === t.acme1.id)!;
        const id = await seedAction(t, {
          type: "updateDocument",
          targetCollection: "projects",
          documentId: t.acme1.id,
          beforeSnapshot: snapshotOf(own),
          proposedData: { tenantId: "globex" },
        });
        const res = await approve(t, "alice", id);
        expect(res.status).toBe(403);
        expect((await t.rows("projects")).find((r) => r.id === t.acme1.id)!.tenantId).toBe("acme");
      });

      it("lets a proposal edit the approver's own record", async () => {
        const t = await setup();
        const own = (await t.rows("projects")).find((r) => r.id === t.acme1.id)!;
        const id = await seedAction(t, {
          type: "updateDocument",
          targetCollection: "projects",
          documentId: t.acme1.id,
          beforeSnapshot: snapshotOf(own),
          proposedData: { name: "AI Renamed" },
        });
        const res = await approve(t, "alice", id);
        expect(res.status, res.text).toBe(200);
        expect((await t.rows("projects")).find((r) => r.id === t.acme1.id)!.name).toBe("AI Renamed");
      });

      it("refuses a proposal that edits another tenant's record", async () => {
        const t = await setup();
        const theirs = (await t.rows("projects")).find((r) => r.id === t.globex1.id)!;
        const id = await seedAction(t, {
          type: "updateDocument",
          targetCollection: "projects",
          documentId: t.globex1.id,
          beforeSnapshot: snapshotOf(theirs),
          proposedData: { name: "AI Hijack" },
        });
        const res = await approve(t, "alice", id);
        expect(res.status, res.text).toBeGreaterThanOrEqual(400);
        expect((await t.rows("projects")).find((r) => r.id === t.globex1.id)!.name).toBe("Globex Rollout");
      });

      it("refuses a proposal that deletes another tenant's record", async () => {
        const t = await setup();
        const theirs = (await t.rows("projects")).find((r) => r.id === t.globex1.id)!;
        const id = await seedAction(t, {
          type: "deleteDocument",
          targetCollection: "projects",
          documentId: t.globex1.id,
          beforeSnapshot: snapshotOf(theirs),
        });
        const res = await approve(t, "alice", id);
        expect(res.status, res.text).toBeGreaterThanOrEqual(400);
        expect((await t.rows("projects")).some((r) => r.id === t.globex1.id)).toBe(true);
      });

      it("creates into the selected tenant for a cross-tenant role", async () => {
        const t = await setup();
        const id = await seedAction(t, {
          type: "createDocument",
          targetCollection: "projects",
          projectId: "globex",
          proposedData: { name: "AI Into Globex" },
        });
        const res = await approve(t, "root", id, { "X-Tenant-Id": "globex" });
        expect(res.status, res.text).toBe(200);
        expect((await t.rows("projects")).find((r) => r.name === "AI Into Globex")?.tenantId).toBe("globex");
      });
    });

    // The delete rule above is a query constraint (the tenant filter). A record in
    // the trash is no longer in its collection, so the rule is matched against the
    // stored snapshot instead. Each tenant works with its own trash, and nobody
    // sees, restores or purges another tenant's deleted records.
    describe("trash", () => {
      type Setup = Awaited<ReturnType<typeof setup>>;
      const trashRows = async (t: Setup) =>
        ((await t.db.find({ collection: "__trash", limit: 100 })).docs as any[]).filter((r) => r.collection === "projects");

      // Moving a record to the trash runs in a transaction. A standalone MongoDB
      // has none (it needs a replica set), so those runs cannot exercise the trash.
      const deleteIntoTrash = async (ctx: { skip: () => void }, t: Setup, who: Caller, id: string) => {
        const res = await t.call(who, "DELETE", `/api/collections/projects/${id}`);
        if (res.status === 500 && /replica set/i.test(res.text)) ctx.skip();
        expect(res.status, res.text).toBeLessThan(300);
      };
      const entriesOf = (res: { json: any }) => (res.json?.docs ?? []) as any[];

      it("lists a tenant's own deleted records and nobody else's", async (ctx) => {
        const t = await setup();
        await deleteIntoTrash(ctx, t, "gus", t.globex2.id);
        await deleteIntoTrash(ctx, t, "alice", t.acme3.id);

        for (const path of ["/api/collections/projects/trash", "/api/trash"]) {
          const gus = await t.call("gus", "GET", path);
          expect(gus.status, path).toBe(200);
          expect(gus.text, path).toContain("Globex Audit");
          expect(gus.text, path).not.toContain("Acme Data");

          const alice = await t.call("alice", "GET", path);
          expect(alice.text, path).toContain("Acme Data");
          expect(alice.text, path).not.toContain("Globex Audit");
        }
      });

      it("lets a cross-tenant role see every tenant's trash", async (ctx) => {
        const t = await setup();
        await deleteIntoTrash(ctx, t, "gus", t.globex2.id);
        await deleteIntoTrash(ctx, t, "alice", t.acme3.id);
        const root = await t.call("root", "GET", "/api/collections/projects/trash");
        expect(root.text).toContain("Globex Audit");
        expect(root.text).toContain("Acme Data");
      });

      it("shows a user with no tenant an empty trash", async (ctx) => {
        const t = await setup();
        await deleteIntoTrash(ctx, t, "gus", t.globex2.id);
        const nina = await t.call("nina", "GET", "/api/collections/projects/trash");
        expect(entriesOf(nina)).toHaveLength(0);
      });

      it("reads one deleted record only for its own tenant", async (ctx) => {
        const t = await setup();
        await deleteIntoTrash(ctx, t, "gus", t.globex2.id);
        const [entry] = await trashRows(t);
        const own = await t.call("gus", "GET", `/api/collections/projects/trash/${entry.id}`);
        expect(own.status).toBe(200);
        const other = await t.call("alice", "GET", `/api/collections/projects/trash/${entry.id}`);
        expect(other.status).toBeGreaterThanOrEqual(403);
        expect(other.text).not.toContain("Globex Audit");
      });

      it("restores a tenant's own deleted record", async (ctx) => {
        const t = await setup();
        await deleteIntoTrash(ctx, t, "gus", t.globex2.id);
        const [entry] = await trashRows(t);
        const res = await t.call("gus", "POST", `/api/collections/projects/trash/${entry.id}/restore`);
        expect(res.status, res.text).toBeLessThan(300);
        const gus = await t.call("gus", "GET", "/api/collections/projects");
        expect(t.names(gus)).toContain("Globex Audit");
        expect(await trashRows(t)).toHaveLength(0);
      });

      it("refuses to restore another tenant's deleted record", async (ctx) => {
        const t = await setup();
        await deleteIntoTrash(ctx, t, "gus", t.globex2.id);
        const [entry] = await trashRows(t);

        const res = await t.call("alice", "POST", `/api/collections/projects/trash/${entry.id}/restore`);
        expect(res.status).toBeGreaterThanOrEqual(400);
        expect((await t.rows("projects")).some((r) => r.id === t.globex2.id)).toBe(false);
        expect(await trashRows(t)).toHaveLength(1);
      });

      it("restores only the caller's own records in a restore-many", async (ctx) => {
        const t = await setup();
        await deleteIntoTrash(ctx, t, "gus", t.globex2.id);
        await deleteIntoTrash(ctx, t, "alice", t.acme3.id);
        const entries = await trashRows(t);
        await t.call("alice", "POST", "/api/collections/projects/trash/restore-many", { ids: entries.map((e) => e.id) });
        const rows = await t.rows("projects");
        expect(rows.some((r) => r.id === t.acme3.id)).toBe(true);
        expect(rows.some((r) => r.id === t.globex2.id)).toBe(false);
      });

      it("permanently deletes only the caller's own trashed record", async (ctx) => {
        const t = await setup();
        await deleteIntoTrash(ctx, t, "gus", t.globex2.id);
        const [entry] = await trashRows(t);
        const other = await t.call("alice", "DELETE", `/api/collections/projects/trash/${entry.id}`);
        expect(other.status).toBeGreaterThanOrEqual(400);
        expect(await trashRows(t)).toHaveLength(1);
        const own = await t.call("gus", "DELETE", `/api/collections/projects/trash/${entry.id}`);
        expect(own.status, own.text).toBeLessThan(300);
        expect(await trashRows(t)).toHaveLength(0);
      });

      it("empties only the caller's own tenant's trash", async (ctx) => {
        const t = await setup();
        await deleteIntoTrash(ctx, t, "gus", t.globex2.id);
        await deleteIntoTrash(ctx, t, "alice", t.acme3.id);
        const res = await t.call("alice", "DELETE", "/api/collections/projects/trash?confirm=projects");
        expect(res.status, res.text).toBeLessThan(300);
        expect(res.json.count).toBe(1);
        const left = await trashRows(t);
        expect(left).toHaveLength(1);
        expect(JSON.stringify(left[0].snapshot)).toContain("Globex Audit");
      });
    });
  });
}
