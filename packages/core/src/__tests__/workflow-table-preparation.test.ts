import { describe, expect, it } from "vitest";
import type { DatabaseAdapter } from "../types/index.js";
import { createWorkflowDocument, simplePublishingWorkflow } from "../workflows.js";
import { InMemoryAdapter } from "./mocks.js";

describe("workflow writes", () => {
  it("creates missing tables before opening the transaction", async () => {
    // Behaves like MySQL: a table comes into being on first use, but never inside a transaction.
    const db = new InMemoryAdapter();
    const tables = new Set<string>();
    const findOne = db.findOne.bind(db);
    db.findOne = ((args) => {
      tables.add(args.collection);
      return findOne(args);
    }) as DatabaseAdapter["findOne"];
    db.transaction = (async (run: (tx: DatabaseAdapter) => Promise<unknown>) => {
      const create = db.create.bind(db);
      const tx = Object.create(db) as DatabaseAdapter;
      tx.create = ((args) => {
        if (!tables.has(args.collection)) throw new Error(`Table "${args.collection}" doesn't exist`);
        return create(args);
      }) as DatabaseAdapter["create"];
      return run(tx);
    }) as DatabaseAdapter["transaction"];

    const collection = { slug: "notes", fields: [], workflow: simplePublishingWorkflow() };
    const { doc } = await createWorkflowDocument({
      config: { db, collections: [collection], globals: [] },
      collection,
      data: { title: "Draft" },
    });

    expect(doc.id).toBeTruthy();
  });
});
