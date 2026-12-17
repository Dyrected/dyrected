import { describe, expect, it } from "vitest";
import { createDyrectedApp } from "../core/src/app.js";
import { signCollectionToken } from "../core/src/auth/token.js";
import { defineCollection, defineConfig, defineGlobal } from "../core/src/index.js";
import { createServerClient, ServiceError } from "../core/src/server-client.js";
import { simplePublishingWorkflow } from "../core/src/workflows.js";
import type { DatabaseAdapter } from "@dyrected/core";

process.env.DYRECTED_JWT_SECRET ||= "my-test-secret-that-is-at-least-32-chars-long";

type Who = "alice" | "gus" | "root";

/**
 * Runs the Server API on a real database adapter.
 *
 * Every write is checked in the database afterwards, because a refused call
 * that still changed a row is the failure that matters. Reads are compared with
 * what the HTTP API answers for the same caller, so the two cannot drift apart.
 */
export function runServerClientE2E(
  name: string,
  createAdapter: () => DatabaseAdapter | Promise<DatabaseAdapter>,
  options: { skip?: boolean } = {},
) {
  const suite = options.skip ? describe.skip : describe;

  suite(`${name} Server API (end to end)`, () => {
    const people: Record<Who, Record<string, unknown>> = {
      alice: { id: "u-alice", sub: "u-alice", collection: "users", email: "alice@acme.test", role: "editor", tenantId: "acme" },
      gus: { id: "u-gus", sub: "u-gus", collection: "users", email: "gus@globex.test", role: "editor", tenantId: "globex" },
      root: { id: "u-root", sub: "u-root", collection: "users", email: "root@platform.test", role: "superadmin" },
    };
    const user = (who: Who) => people[who] as any;

    const tenantRule = ({ user }: { user?: Record<string, any> | null }) => {
      if (!user) return false;
      if (user.role === "superadmin") return true;
      return user.tenantId ? { tenantId: { equals: user.tenantId } } : false;
    };
    const signedIn = ({ user }: { user?: unknown }) => Boolean(user);
    const tenantAccess = { read: tenantRule, update: tenantRule, delete: tenantRule, create: signedIn };

    async function setup(options: { failLedger?: boolean } = {}) {
      const db = await createAdapter();
      const config = defineConfig({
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
            access: tenantAccess,
            hooks: {
              beforeChange: [({ data }: any) => ({ ...data, slug: String(data.name ?? "").toLowerCase().replace(/\s+/g, "-") })],
            },
            fields: [
              { name: "name", type: "text" },
              { name: "slug", type: "text" },
              { name: "code", type: "text", immutable: true },
              { name: "budget", type: "number" },
              { name: "tenantId", type: "text" },
              { name: "internalNotes", type: "text", access: { read: ({ user }: any) => user?.role === "superadmin" } },
            ],
          }),
          defineCollection({
            slug: "tasks",
            access: tenantAccess,
            fields: [
              { name: "title", type: "text" },
              { name: "project", type: "relationship", relationTo: "projects" },
              { name: "tenantId", type: "text" },
            ],
          }),
          defineCollection({
            slug: "notes",
            trash: false,
            fields: [
              { name: "title", type: "text" },
              { name: "body", type: "text" },
              { name: "rank", type: "number" },
            ],
          }),
          defineCollection({
            slug: "articles",
            workflow: simplePublishingWorkflow(),
            fields: [{ name: "title", type: "text" }],
          }),
          defineCollection({
            slug: "payments",
            fields: [{ name: "reference", type: "text" }],
            hooks: {
              beforeCommit: [
                async ({ doc, operation, tx }: any) => {
                  await tx.create({ collection: "ledger", data: { paymentId: doc.id, operation } });
                  if (options.failLedger) throw new Error("ledger unavailable");
                },
              ],
            },
          }),
          defineCollection({ slug: "ledger", fields: [{ name: "paymentId", type: "text" }, { name: "operation", type: "text" }] }),
          defineCollection({
            slug: "plans",
            initialData: [{ name: "Free" }, { name: "Pro" }],
            fields: [{ name: "name", type: "text" }],
          }),
        ],
        globals: [
          defineGlobal({
            slug: "settings",
            access: { update: signedIn },
            fields: [
              { name: "siteName", type: "text" },
              { name: "tagline", type: "text" },
            ],
          }),
          defineGlobal({
            slug: "defaults",
            initialData: { siteName: "Seeded" },
            fields: [{ name: "siteName", type: "text" }],
          }),
        ],
      } as any);

      const server = createServerClient(config, { allowOverrideAccess: true });
      const trusted = { overrideAccess: true } as const;

      // The first call creates the tables, as the app does at startup.
      await server.collection("users").find({}, trusted);

      // A shared server database keeps rows between tests and runs, so start clean.
      for (const collection of [
        "users", "projects", "tasks", "notes", "articles", "payments", "ledger", "plans",
        "__trash", "__workflow_history", "__lifecycle_events",
      ]) {
        try {
          const existing = await db.find({ collection, limit: 1000 });
          for (const row of existing.docs as any[]) await db.delete({ collection, id: row.id });
        } catch {
          /* the collection does not exist on this adapter yet */
        }
      }
      for (const slug of ["settings", "defaults"]) await db.updateGlobal({ slug, data: {} });

      const rows = async (collection: string) => (await db.find({ collection, limit: 1000 })).docs as any[];

      const app = await createDyrectedApp(config);
      const http = async (who: Who | "anon", path: string) => {
        const token =
          who === "anon"
            ? undefined
            : await signCollectionToken({ sub: people[who].id as string, email: people[who].email as string, collection: "users" });
        const res = await app.request(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        return { status: res.status, json: (await res.json().catch(() => null)) as any };
      };
      for (const person of Object.values(people)) await db.create({ collection: "users", data: { ...person } });

      return { db, server, trusted, rows, http };
    }

    describe("reading", () => {
      it("filters, sorts, searches and pages the way the database does", async () => {
        const { server, trusted } = await setup();
        const notes = server.collection("notes");
        for (const [i, title] of ["Delta", "Alpha", "Charlie", "Bravo", "Echo"].entries()) {
          await notes.create({ title, body: `body ${title}`, rank: i + 1 }, trusted);
        }

        const sorted = await notes.find({ sort: "title" });
        expect(sorted.docs.map((d: any) => d.title)).toEqual(["Alpha", "Bravo", "Charlie", "Delta", "Echo"]);
        expect(sorted.total).toBe(5);

        const second = await notes.find({ sort: "title", limit: 2, page: 2 });
        expect(second.docs.map((d: any) => d.title)).toEqual(["Charlie", "Delta"]);
        expect(second.total).toBe(5);

        const filtered = await notes.find({ where: { rank: { greater_than: 3 } }, sort: "-rank" });
        expect(filtered.docs.map((d: any) => d.title)).toEqual(["Echo", "Bravo"]);

        const found = await notes.find({ search: "Charlie" });
        expect(found.docs.map((d: any) => d.title)).toEqual(["Charlie"]);
      });

      it("answers the same as the HTTP API for the same caller", async () => {
        const { server, trusted, http } = await setup();
        const projects = server.collection("projects");
        await projects.create({ name: "Acme One", budget: 1, tenantId: "acme", internalNotes: "secret" }, trusted);
        await projects.create({ name: "Globex One", budget: 2, tenantId: "globex" }, trusted);
        const note = await server.collection("notes").create({ title: "N", rank: 1 }, trusted);

        for (const who of ["alice", "gus", "root"] as const) {
          const viaClient = await projects.find({ sort: "name" }, { user: user(who) });
          const viaHttp = await http(who, "/api/collections/projects?sort=name");
          expect(viaHttp.status).toBe(200);
          expect(JSON.parse(JSON.stringify(viaClient)), who).toEqual(viaHttp.json);
        }

        const one = await server.collection("notes").findOne(note.id);
        expect(JSON.parse(JSON.stringify(one))).toEqual((await http("anon", `/api/collections/notes/${note.id}`)).json);
      });

      it("fills in related records, and keeps only the ID of one the reader may not see", async () => {
        const { server, trusted } = await setup();
        const acme = await server.collection("projects").create({ name: "Acme Site", tenantId: "acme" }, trusted);
        const globex = await server.collection("projects").create({ name: "Globex Site", tenantId: "globex" }, trusted);
        const own = await server.collection("tasks").create({ title: "own", project: acme.id, tenantId: "acme" }, trusted);
        const crossed = await server.collection("tasks").create({ title: "crossed", project: globex.id, tenantId: "acme" }, trusted);

        const tasks = server.collection("tasks");
        expect((await tasks.findOne(own.id, { depth: 1 }, { user: user("alice") })).project).toMatchObject({ name: "Acme Site" });
        expect((await tasks.findOne(crossed.id, { depth: 1 }, { user: user("alice") })).project).toBe(globex.id);
        expect((await tasks.findOne(crossed.id, { depth: 1 }, { overrideAccess: true })).project).toMatchObject({ name: "Globex Site" });
      });

      it("hides fields the reader may not read", async () => {
        const { server, trusted } = await setup();
        const created = await server.collection("projects").create({ name: "P", tenantId: "acme", internalNotes: "secret" }, trusted);
        const projects = server.collection("projects");
        expect(await projects.findOne(created.id, {}, { user: user("alice") })).not.toHaveProperty("internalNotes");
        expect((await projects.findOne(created.id, {}, { user: user("root") })).internalNotes).toBe("secret");
      });
    });

    describe("writing", () => {
      it("runs hooks, stamps the author and stores the document", async () => {
        const { server, rows } = await setup();
        const created = await server.collection("projects").create({ name: "Big Launch", budget: 5 }, { user: user("alice") });

        expect(created).toMatchObject({ name: "Big Launch", slug: "big-launch", tenantId: "acme", createdBy: "u-alice" });
        const stored = (await rows("projects")).find((r) => r.id === created.id);
        expect(stored).toMatchObject({ slug: "big-launch", tenantId: "acme", budget: 5 });
      });

      it("refuses a caller the access rules refuse, and changes nothing", async () => {
        const { server, trusted, rows } = await setup();
        const acme = await server.collection("projects").create({ name: "Acme", tenantId: "acme" }, trusted);

        await expect(server.collection("projects").create({ name: "Anon" })).rejects.toMatchObject({ statusCode: 403 });
        await expect(
          server.collection("projects").update(acme.id, { name: "Hijacked" }, { user: user("gus") }),
        ).rejects.toMatchObject({ statusCode: 403 });
        await expect(server.collection("projects").delete(acme.id, {}, { user: user("gus") })).rejects.toMatchObject({
          statusCode: 403,
        });

        const stored = await rows("projects");
        expect(stored.map((r) => r.name)).toEqual(["Acme"]);
        expect(await rows("__trash")).toHaveLength(0);
      });

      it("rejects writing into another tenant, but lets a cross-tenant role choose", async () => {
        const { server, rows } = await setup();
        const projects = server.collection("projects");

        await expect(projects.create({ name: "Smuggled", tenantId: "globex" }, { user: user("alice") })).rejects.toMatchObject({
          statusCode: 403,
        });
        expect(await rows("projects")).toHaveLength(0);

        const chosen = await projects.create({ name: "Into Globex", tenantId: "globex" }, { user: user("root") });
        expect(chosen.tenantId).toBe("globex");

        await expect(projects.update(chosen.id, { tenantId: "acme" }, { user: user("gus") })).rejects.toMatchObject({
          statusCode: 403,
        });
        expect((await rows("projects"))[0].tenantId).toBe("globex");
      });

      it("keeps an immutable field, even for trusted code", async () => {
        const { server, trusted, rows } = await setup();
        const created = await server.collection("projects").create({ name: "P", code: "A-1", tenantId: "acme" }, trusted);

        await expect(server.collection("projects").update(created.id, { code: "B-2" }, trusted)).rejects.toThrow(/immutable/);
        expect((await rows("projects"))[0].code).toBe("A-1");
      });

      it("never stores a plain password and never returns one", async () => {
        const { server, trusted, rows } = await setup();
        const created = await server.collection("users").create({ email: "new@acme.test", password: "correct-horse-1", role: "editor" }, trusted);

        expect(created).not.toHaveProperty("password");
        const stored = (await rows("users")).find((r) => r.id === created.id);
        expect(stored.password).toBeTruthy();
        expect(stored.password).not.toBe("correct-horse-1");

        await server.collection("users").update(created.id, { password: "something-else-2", role: "admin" }, trusted);
        expect((await rows("users")).find((r) => r.id === created.id).password).toBe(stored.password);
      });
    });

    describe("deleting", () => {
      it("moves a document to the trash, and removes it for good on request", async () => {
        const { server, trusted, rows } = await setup();
        const projects = server.collection("projects");
        const first = await projects.create({ name: "First", tenantId: "acme" }, trusted);
        const second = await projects.create({ name: "Second", tenantId: "acme" }, trusted);

        await projects.delete(first.id, {}, { user: user("alice") });
        expect((await rows("projects")).map((r) => r.id)).toEqual([second.id]);
        expect((await rows("__trash")).map((r) => r.docId)).toEqual([first.id]);
        await expect(projects.findOne(first.id, {}, trusted)).rejects.toMatchObject({ statusCode: 404 });

        await projects.delete(second.id, { permanent: true }, { user: user("alice") });
        expect(await rows("projects")).toHaveLength(0);
        expect((await rows("__trash")).map((r) => r.docId)).toEqual([first.id]);
      });

      it("removes a document at once when the collection has no trash", async () => {
        const { server, trusted, rows } = await setup();
        const note = await server.collection("notes").create({ title: "Gone" }, trusted);
        await server.collection("notes").delete(note.id);
        expect(await rows("notes")).toHaveLength(0);
        expect(await rows("__trash")).toHaveLength(0);
      });
    });

    describe("transactions", () => {
      it("writes the hook's record together with the document", async () => {
        const { server, trusted, rows } = await setup();
        const payment = await server.collection("payments").create({ reference: "R1" }, trusted);
        await server.collection("payments").update(payment.id, { reference: "R2" }, trusted);

        expect((await rows("ledger")).map((r) => r.operation).sort()).toEqual(["create", "update"]);
      });

      it("rolls the document back when the hook throws", async () => {
        const { server, trusted, rows } = await setup({ failLedger: true });
        await expect(server.collection("payments").create({ reference: "R1" }, trusted)).rejects.toThrow(/ledger unavailable/);

        expect(await rows("payments")).toHaveLength(0);
        expect(await rows("ledger")).toHaveLength(0);
      });
    });

    describe("workflow", () => {
      it("keeps a draft from visitors and shows it to trusted code", async () => {
        const { server, trusted, rows, http } = await setup();
        const articles = server.collection("articles");
        const draft = await articles.create({ title: "Draft" }, trusted);

        expect((await rows("articles"))[0].__workflow).toMatchObject({ state: "draft" });
        expect((await articles.find({}, trusted)).docs.map((d: any) => d.id)).toEqual([draft.id]);

        const visitors = await articles.find();
        const overHttp = await http("anon", "/api/collections/articles");
        expect(visitors.docs.map((d: any) => d.id)).toEqual(overHttp.json.docs.map((d: any) => d.id));
        expect(visitors.total).toBe(overHttp.json.total);
      });

      it("saves a change to a draft without touching the stored revision count wrongly", async () => {
        const { server, trusted, rows } = await setup();
        const articles = server.collection("articles");
        const draft = await articles.create({ title: "One" }, trusted);
        const updated = await articles.update(draft.id, { title: "Two" }, trusted);

        expect(updated.title).toBe("Two");
        expect((await rows("articles"))[0]).toMatchObject({ title: "Two", __workflow: { revision: 2 } });
      });
    });

    describe("globals", () => {
      it("merges updates and keeps fields that were not sent", async () => {
        const { server } = await setup();
        const settings = server.global("settings");

        await expect(settings.update({ siteName: "X" })).rejects.toMatchObject({ statusCode: 403 });
        await settings.update({ siteName: "Acme", tagline: "Hello" }, { user: user("alice") });
        await settings.update({ tagline: "Hi" }, { user: user("alice") });

        expect(await settings.get()).toMatchObject({ siteName: "Acme", tagline: "Hi" });
      });
    });

    describe("seeding", () => {
      it("fills an empty collection from initialData the first time it is read", async () => {
        const { server, trusted, rows } = await setup();
        const first = await server.collection("plans").find({ sort: "name" });
        expect(first.docs.map((d: any) => d.name)).toEqual(["Free", "Pro"]);

        await server.collection("plans").find();
        expect(await rows("plans")).toHaveLength(2);
        expect((await server.collection("plans").find({}, trusted)).total).toBe(2);
      });

      it("fills an empty global from initialData", async () => {
        const { server } = await setup();
        expect(await server.global("defaults").get()).toMatchObject({ siteName: "Seeded" });
      });
    });

    describe("errors", () => {
      it("throws a ServiceError that carries the HTTP status", async () => {
        const { server } = await setup();
        const error = await server.collection("notes").findOne("does-not-exist").catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ServiceError);
        expect(error).toMatchObject({ statusCode: 404 });
      });
    });
  });
}
