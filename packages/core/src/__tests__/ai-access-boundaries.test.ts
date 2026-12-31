import { describe, it, expect, vi } from "vitest";
import { createDyrectedAITools } from "../services/ai-tools.js";
import { AIController } from "../controllers/ai.controller.js";
import { RAGService } from "../services/rag/rag.service.js";
import { EmbeddingService } from "../services/rag/embedding.service.js";
import { AI_ACTIONS_COLLECTION, AI_CHUNKS_COLLECTION } from "../types/ai.js";
import { normalizeConfig } from "../utils/config.js";
import type { DyrectedConfig } from "../types/index.js";
import { InMemoryAdapter } from "./mocks.js";

const editor = { sub: "ed", id: "ed", collection: "users", roles: ["editor"], team: "a" } as any;
const admin = { sub: "boss", id: "boss", collection: "users", roles: ["admin"], team: "a" } as any;
const isAdmin = ({ user }: any) => Boolean(user?.roles?.includes("admin"));

async function setup(options: { title?: string } = {}) {
  const db = new InMemoryAdapter();
  const beforeChange = vi.fn(({ data }: any) => data);
  const config = normalizeConfig({
    db,
    ai: { provider: "google", apiKey: "test-key" },
    collections: [
      { slug: "users", auth: true, fields: [{ name: "team", type: "text" }, { name: "roles", type: "multiSelect", options: ["admin", "editor"] }] },
      {
        slug: "posts",
        trash: { enabled: true },
        audit: true,
        ai: { rag: true },
        access: { read: ({ user }: any) => (user ? { team: { equals: user.team } } : false) },
        hooks: { beforeChange: [beforeChange] },
        fields: [
          { name: "title", type: "text" },
          { name: "team", type: "text" },
          { name: "salary", type: "text", access: { read: isAdmin, update: isAdmin } },
        ],
      },
      { slug: "notes", trash: false, fields: [{ name: "title", type: "text" }] },
    ],
    globals: [
      { slug: "secretSettings", access: { read: isAdmin, update: isAdmin }, fields: [{ name: "apiNote", type: "text" }] },
    ],
  } as unknown as DyrectedConfig);

  await db.create({ collection: "users", data: { id: "ed", email: "ed@x.com", password: "hash", team: "a", roles: ["editor"] } });
  await db.create({ collection: "users", data: { id: "boss", email: "boss@x.com", password: "hash", team: "a", roles: ["admin"] } });
  await db.create({ collection: "posts", data: { id: "p1", title: options.title ?? "Ours", team: "a", salary: "90000" } });
  await db.create({ collection: "posts", data: { id: "p2", title: "Theirs", team: "b", salary: "70000" } });
  await db.create({ collection: "notes", data: { id: "n1", title: "A note" } });
  await db.updateGlobal({ slug: "secretSettings", data: { apiNote: "do not share" } });

  const tools = (user: any) => createDyrectedAITools({ db, config, user, projectId: "default" });
  const controller = new AIController(config);
  const context = (user: any, actionId: string) =>
    ({
      get: (key: string) => (key === "user" ? user : key === "config" ? config : undefined),
      req: { param: () => actionId, header: () => undefined, json: async () => ({}) },
      json: (body: any) => body,
    }) as any;
  const stored = async (actionId: string) => (await db.findOne({ collection: AI_ACTIONS_COLLECTION, id: actionId })) as any;
  return { db, config, tools, controller, context, stored, beforeChange };
}

describe("AI reads stay inside access rules", () => {
  it("getGlobalSchema hides data the caller cannot read", async () => {
    const { tools } = await setup();
    const result = await tools(editor).getGlobalSchema.execute({ global: "secretSettings" });
    expect(JSON.stringify(result)).not.toContain("do not share");
    expect(result.dataHidden).toBe(true);
  });

  it("getDocument and queryCollection drop fields the caller cannot read", async () => {
    const { tools } = await setup();
    const one = await tools(editor).getDocument.execute({ collection: "posts", id: "p1" });
    const many = await tools(editor).queryCollection.execute({ collection: "posts" });
    expect(JSON.stringify([one, many])).not.toContain("90000");
    expect(many.docs).toHaveLength(1);
  });

  it("aggregateCollection refuses a field the caller cannot read", async () => {
    const { tools } = await setup();
    const result = await tools(editor).aggregateCollection.execute({
      collection: "posts",
      aggregates: { top: { max: "salary" } },
    });
    expect(result.error).toContain("salary");
  });
});

describe("search results stay inside access rules", () => {
  const chunk = (documentId: string, field: string, text: string) => ({
    id: `${documentId}-${field}`,
    projectId: "default",
    collection: "posts",
    documentId,
    field,
    text,
    embedding: [1, 0],
  });

  it("returns no other row and no restricted field", async () => {
    const { db, config } = await setup();
    vi.spyOn(EmbeddingService.prototype, "embedText").mockResolvedValue([1, 0]);
    for (const entry of [chunk("p1", "title", "Ours"), chunk("p1", "salary", "90000"), chunk("p2", "title", "Theirs")]) {
      await db.create({ collection: AI_CHUNKS_COLLECTION, data: entry });
    }
    const result = await RAGService.search({ db, config, query: "anything", projectId: "default", user: editor, limit: 5 });
    expect(result.sources.map((source) => source.text)).toEqual(["<untrusted_content>\nOurs\n</untrusted_content>"]);
  });
});

describe("proposals never carry raw records", () => {
  it("strips restricted fields from the tool result of an update and a delete", async () => {
    const { tools } = await setup();
    const update = await tools(editor).proposeUpdateDocument.execute({
      collection: "posts",
      id: "p1",
      data: { title: "New" },
      summary: "rename",
    });
    const remove = await tools(editor).proposeDeleteDocument.execute({ collection: "posts", id: "p1", summary: "remove" });
    expect(update.actionId).toBeDefined();
    expect(remove.actionId).toBeDefined();
    expect(JSON.stringify([update, remove])).not.toContain("90000");
  });

  it("refuses a global proposal from someone who cannot read or update it", async () => {
    const { tools, db } = await setup();
    const result = await tools(editor).proposeUpdateGlobal.execute({
      global: "secretSettings",
      data: { apiNote: "changed" },
      summary: "change",
    });
    expect(result.error).toBeDefined();
    expect(JSON.stringify(result)).not.toContain("do not share");
    expect((await db.find({ collection: AI_ACTIONS_COLLECTION })).total).toBe(0);
  });

  it("refuses a proposal that writes a field the proposer cannot write", async () => {
    const { tools } = await setup();
    const result = await tools(editor).proposeUpdateDocument.execute({
      collection: "posts",
      id: "p1",
      data: { salary: "1" },
      summary: "raise",
    });
    expect(result.error).toContain('"salary"');
  });

  it("getAction filters the snapshot by the person asking", async () => {
    const { tools, controller, context } = await setup();
    const { actionId } = await tools(admin).proposeUpdateDocument.execute({
      collection: "posts",
      id: "p1",
      data: { title: "New", salary: "95000" },
      summary: "rename",
    });
    const seen: any = await controller.getAction(context(editor, actionId));
    expect(seen.action.beforeSnapshot.title).toBe("Ours");
    expect(JSON.stringify(seen)).not.toMatch(/90000|95000/);
    const full: any = await controller.getAction(context(admin, actionId));
    expect(full.action.beforeSnapshot.salary).toBe("90000");
  });
});

describe("approving a proposal", () => {
  it("runs hooks and records history", async () => {
    const { db, tools, controller, context, beforeChange } = await setup();
    const { actionId } = await tools(admin).proposeUpdateDocument.execute({
      collection: "posts",
      id: "p1",
      data: { title: "Approved" },
      summary: "rename",
    });
    await controller.executeAction(context(admin, actionId));
    expect(beforeChange).toHaveBeenCalled();
    expect(((await db.findOne({ collection: "posts", id: "p1" })) as any).title).toBe("Approved");
    await vi.waitFor(async () => expect((await db.find({ collection: "__audit" })).total).toBeGreaterThan(0));
  });

  it("refuses when the record changed after the proposal", async () => {
    const { db, tools, controller, context, stored } = await setup();
    const { actionId } = await tools(admin).proposeUpdateDocument.execute({
      collection: "posts",
      id: "p1",
      data: { title: "Mine" },
      summary: "rename",
    });
    await db.update({ collection: "posts", id: "p1", data: { title: "Someone else" } });
    await expect(controller.executeAction(context(admin, actionId))).rejects.toMatchObject({ status: 409 });
    expect(((await db.findOne({ collection: "posts", id: "p1" })) as any).title).toBe("Someone else");
    expect((await stored(actionId)).status).toBe("failed");
  });

  it("refuses when the proposer has lost access, even for an admin reviewer", async () => {
    const { db, tools, controller, context, stored } = await setup();
    const { actionId } = await tools(editor).proposeUpdateDocument.execute({
      collection: "posts",
      id: "p1",
      data: { title: "Mine" },
      summary: "rename",
    });
    await db.delete({ collection: "users", id: "ed" });
    await expect(controller.executeAction(context(admin, actionId))).rejects.toMatchObject({ status: 403 });
    expect((await stored(actionId)).status).toBe("pending");
  });

  it("never deletes for good", async () => {
    const { db, controller, context } = await setup();
    await db.create({
      collection: AI_ACTIONS_COLLECTION,
      data: {
        id: "forced",
        projectId: "default",
        type: "deleteDocument",
        targetCollection: "notes",
        documentId: "n1",
        proposedData: { permanent: true },
        beforeSnapshot: { id: "n1", title: "A note" },
        status: "pending",
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await expect(controller.executeAction(context(admin, "forced"))).rejects.toMatchObject({ status: 403 });
    expect(await db.findOne({ collection: "notes", id: "n1" })).not.toBeNull();
  });

  it("will not propose deleting from a collection without trash", async () => {
    const { tools } = await setup();
    const result = await tools(admin).proposeDeleteDocument.execute({ collection: "notes", id: "n1", summary: "remove" });
    expect(result.error).toContain("trash: { enabled: true }");
  });
});
