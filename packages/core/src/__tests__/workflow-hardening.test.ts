import { describe, expect, it } from "vitest";
import { InMemoryAdapter } from "./mocks.js";
import { createDyrectedApp } from "../app.js";
import { signCollectionToken } from "../auth/token.js";
import { CollectionService } from "../services/collection.service.js";
import { defineAction, defineCollection, defineConfig } from "../index.js";
import {
  createWorkflowDocument,
  definePublishingWorkflow,
  initializeWorkflowDocument,
  saveWorkflowDraft,
  transitionWorkflow,
} from "../workflows.js";
import type { AuthenticatedUser, WorkflowMetadata } from "../types/index.js";

const workflow = definePublishingWorkflow({
  editors: ["writer"],
  publishers: ["approver"],
  lockDuringReview: true,
  requireAnotherApprover: true,
});
const Articles = defineCollection({ slug: "articles", workflow, fields: [{ name: "title", type: "text" }] });
const Users = defineCollection({ slug: "users", auth: true, fields: [] });

const user = (sub: string, ...roles: string[]): AuthenticatedUser => ({ sub, email: `${sub}@test.com`, roles, collection: "users" });
const writer = user("writer-1", "writer");
const approver = user("approver-1", "approver");
const both = user("both-1", "writer", "approver");
const reader = user("reader-1", "viewer");

function setup() {
  const db = new InMemoryAdapter();
  const config = defineConfig({ collections: [Users, Articles], globals: [], db });
  const service = new CollectionService(Articles);
  const scope = (who: AuthenticatedUser) => ({ config, user: who, req: undefined, overrideAccess: false }) as never;
  const move = (id: string, transitionName: string, who: AuthenticatedUser) =>
    transitionWorkflow({ config, collection: Articles, id, transitionName, user: who, comment: "ok", req: {} as never });
  const stored = async (id: string) => (await db.findOne({ collection: "articles", id }))!;
  const meta = async (id: string) => (await stored(id)).__workflow as WorkflowMetadata;
  const draft = async (who: AuthenticatedUser) =>
    (
      await createWorkflowDocument({
        config,
        collection: Articles,
        data: initializeWorkflowDocument({ title: "Draft" }, workflow),
        user: who,
      })
    ).doc;
  return { db, config, service, scope, move, stored, meta, draft };
}

describe("publishing data sent by a client", () => {
  const forged = { __published: { title: "Never approved" }, __workflow: { state: "published", revision: 9 } };

  it("is ignored on an ordinary save", async () => {
    const { service, scope, draft, stored, meta } = setup();
    const { id } = await draft(writer);

    await service.update({ id, data: { title: "Edited", ...forged } }, scope(writer));

    expect((await stored(id)).__published).toBeUndefined();
    expect((await meta(id)).state).toBe("draft");
    expect((await service.publishedVersion({ id }, scope(writer))).published).toBeNull();
  });

  it("is ignored when an entry is created", async () => {
    const { service, scope, stored, meta } = setup();

    const created = await service.create({ title: "New", ...forged }, scope(writer));

    expect((await stored(created.id)).__published).toBeUndefined();
    expect((await meta(created.id)).state).toBe("draft");
  });
});

describe("a save that lands while the entry is submitted", () => {
  it("is refused once the entry is locked, and leaves the review as it was", async () => {
    const { config, draft, move, stored, meta } = setup();
    const { id } = await draft(writer);
    const readBeforeSubmit = await stored(id);
    await move(id, "submit", writer);

    await expect(
      saveWorkflowDraft({ config, collection: Articles, id, originalDoc: readBeforeSubmit, data: { title: "Sneaked in" }, user: writer, enforceLock: true }),
    ).rejects.toMatchObject({ statusCode: 409 });

    expect((await stored(id)).title).toBe("Draft");
    expect((await meta(id)).state).toBe("in_review");
  });
});

describe("who worked on an entry", () => {
  it("lets a publisher approve someone else's later edit of what they published", async () => {
    const { service, scope, draft, move } = setup();
    const { id } = await draft(writer);
    await move(id, "submit", writer);
    await move(id, "publish", approver);

    await service.update({ id, data: { title: "Second edit" } }, scope(writer));
    // The simple case: the entry is a draft again and the earlier publisher had no hand in this edit.
    const meta = (await service.findOne({ id }, scope(approver)))._workflow as WorkflowMetadata;

    expect(meta.movedBy).toBeUndefined();
  });
});

describe("workflow history", () => {
  it("names people only to those who can see drafts", async () => {
    const { db, service, scope, draft, move } = setup();
    await db.create({ collection: "users", data: { id: "writer-1", name: "Ada Owner" } });
    const { id } = await draft(writer);
    await move(id, "submit", writer);
    await move(id, "publish", approver);

    expect((await service.workflowHistory({ id }, scope(writer))).docs.some((row) => row.actorName === "Ada Owner")).toBe(true);
    expect((await service.workflowHistory({ id }, scope(reader))).docs.every((row) => !row.actorName)).toBe(true);
  });
});

describe("replacing the file of a workflow upload", () => {
  const Files = defineCollection({ slug: "files", upload: true, workflow, fields: [{ name: "title", type: "text" }] });

  function fileSetup() {
    const db = new InMemoryAdapter();
    const kept: string[] = [];
    const storage = {
      upload: async ({ filename, mimeType }: { filename: string; mimeType: string }) => {
        kept.push(filename);
        return { filename, url: `/media/${filename}`, mimeType, filesize: 1 };
      },
      delete: async ({ filename }: { filename: string }) => {
        kept.splice(kept.indexOf(filename), 1);
      },
    };
    const config = defineConfig({ collections: [Files], globals: [], db, storage: storage as never });
    const service = new CollectionService(Files);
    const scope = (who: AuthenticatedUser) => ({ config, user: who, req: undefined, overrideAccess: false }) as never;
    const move = (id: string, transitionName: string, who: AuthenticatedUser) =>
      transitionWorkflow({ config, collection: Files, id, transitionName, user: who, req: {} as never });
    const file = (name: string) => new File([new Uint8Array([1])], name, { type: "text/plain" });
    return { db, kept, service, scope, move, file };
  }

  it("counts the person replacing it as an author", async () => {
    const { db, service, scope, move, file } = fileSetup();
    const { id } = await service.upload({ file: file("a.txt") }, scope(writer));
    await service.replaceFile({ id, file: file("b.txt") }, scope(both));
    await move(id, "submit", writer);

    await expect(move(id, "publish", both)).rejects.toMatchObject({ statusCode: 403 });
    expect(((await db.findOne({ collection: "files", id }))!.__workflow as WorkflowMetadata).contributors).toContain("both-1");
  });

  it("keeps the published file until the new one is published", async () => {
    const { service, scope, move, file, kept } = fileSetup();
    const { id } = await service.upload({ file: file("a.txt") }, scope(writer));
    await move(id, "submit", writer);
    await move(id, "publish", approver);
    const live = kept[0];

    await service.replaceFile({ id, file: file("b.txt") }, scope(writer));

    expect(kept).toContain(live);
    expect((await service.publishedVersion({ id }, scope(writer))).published).toMatchObject({ filename: live });
  });
});

describe("an action condition that reads the presented record", () => {
  process.env.DYRECTED_JWT_SECRET ||= "test-only-secret";
  it("runs when the button the editor saw was allowed to show", async () => {
    const db = new InMemoryAdapter();
    const Orders = defineCollection({
      slug: "orders",
      drafts: true,
      fields: [
        { name: "status", type: "text", defaultValue: "pending" },
        { name: "note", type: "text" },
      ],
      actions: [
        defineAction({
          name: "ship",
          label: "Ship",
          condition: "_workflow.state == 'draft' && status == 'pending'",
          mutation: { note: "shipped" },
        }),
      ],
    });
    db.seed("orders", [{ id: "o1", __workflow: { state: "draft", revision: 1 } }]);
    const app = await createDyrectedApp(defineConfig({ collections: [Users, Orders], globals: [], db }));
    await db.create({ collection: "users", data: { id: "staff-1", email: "s@test.com" } });
    const token = await signCollectionToken({ sub: "staff-1", email: "s@test.com", collection: "users" });

    const res = await app.request("/api/collections/orders/actions/ship", {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id: "o1" }),
    });

    expect(res.status).toBe(200);
  });
});
