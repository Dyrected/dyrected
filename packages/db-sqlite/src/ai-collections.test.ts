import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SqliteAdapter } from "./index.js";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

/** The AI assistant stores conversations through the same calls as any other collection. */
describe("AI collections", () => {
  it("saves, lists, updates and deletes a thread and its messages", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dyrected-sqlite-"));
    dirs.push(dir);
    const db = new SqliteAdapter({ filename: path.join(dir, "test.db") });
    const threads = "_dyrected_ai_threads";
    const messages = "_dyrected_ai_messages";

    await db.create({ collection: threads, data: { id: "t1", projectId: "default", userId: "users:ada", title: "New", createdAt: new Date(), updatedAt: new Date() } });
    await db.create({ collection: messages, data: { id: "m1", threadId: "t1", role: "user", content: "Hi", parts: [{ type: "text", text: "Hi" }], createdAt: new Date() } });
    await db.update({ collection: threads, id: "t1", data: { title: "Plans", updatedAt: new Date() } });

    const mine = await db.find({ collection: threads, where: { projectId: "default", userId: { in: ["users:ada", "ada"] } }, sort: "-updatedAt" });
    expect(mine.docs).toMatchObject([{ id: "t1", title: "Plans", userId: "users:ada" }]);
    const history = await db.find({ collection: messages, where: { threadId: "t1" }, sort: "createdAt" });
    expect(history.docs).toMatchObject([{ id: "m1", content: "Hi", parts: [{ type: "text", text: "Hi" }] }]);

    // Both lookups are indexed, so they stay quick as history grows.
    const plan = (sql: string) => JSON.stringify((db as any).sqlite.prepare(`EXPLAIN QUERY PLAN ${sql}`).all());
    expect(plan("SELECT * FROM collection__dyrected_ai_threads WHERE json_extract(data, '$.projectId') = 'a' AND json_extract(data, '$.userId') = 'b'"))
      .toContain("idx_collection__dyrected_ai_threads_owner");
    expect(plan("SELECT * FROM collection__dyrected_ai_messages WHERE json_extract(data, '$.threadId') = 'a' ORDER BY created_at DESC"))
      .toContain("idx_collection__dyrected_ai_messages_thread");

    await db.delete({ collection: messages, id: "m1" });
    await db.delete({ collection: threads, id: "t1" });
    expect(await db.findOne({ collection: threads, id: "t1" })).toBeNull();
  });
});
