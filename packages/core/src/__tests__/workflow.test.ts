import { describe, it, expect, vi, beforeEach } from "vitest";
import { InMemoryAdapter } from "./mocks.js";
import { defineCollection, defineConfig } from "../index.js";
import {
  publishingWorkflow,
  definePublishingWorkflow,
  availableWorkflowTransitions,
  workflowLockMessage,
  simplePublishingWorkflow,
  initializeWorkflowDocument,
  materializeWorkflowDocument,
  transitionWorkflow,
  saveWorkflowDraft,
  createWorkflowDocument,
  dispatchPendingLifecycleEvents,
  WORKFLOW_HISTORY_COLLECTION,
  LIFECYCLE_EVENTS_COLLECTION,
} from "../workflows.js";
import type { AuthenticatedUser, WorkflowMetadata } from "../types/index.js";
import { EditorialPosts } from "./fixtures/editorial-workflow.js";
import { resolveActorNames } from "../utils/actor-names.js";
import { CollectionService } from "../services/collection.service.js";
import { generateOpenApi } from "../utils/openapi.js";
import { createDyrectedApp } from "../app.js";

// ─── Shared config builders ───────────────────────────────────────────────────

function makeConfig(db: InMemoryAdapter) {
  return defineConfig({ collections: [EditorialPosts], globals: [], db });
}

function makeUser(role: "editor" | "publisher" | "admin"): AuthenticatedUser {
  return { sub: `user-${role}`, email: `${role}@test.com`, roles: [role], collection: "users" };
}

async function seedPost(db: InMemoryAdapter, id: string) {
  const raw = { id, title: "Hello", body: "World" };
  const initialized = initializeWorkflowDocument(raw, publishingWorkflow());
  const doc = { id, ...initialized };
  await db.create({ collection: "posts", data: doc });
  return doc;
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("publishingWorkflow template", () => {
  it("initializes a document with __workflow in draft state", () => {
    const doc = initializeWorkflowDocument({ title: "Test" }, publishingWorkflow());
    const workflow = doc.__workflow as WorkflowMetadata;
    expect(workflow.state).toBe("draft");
    expect(workflow.revision).toBe(1);
    expect(workflow.publishedRevision).toBeUndefined();
    expect(workflow.publishedAt).toBeUndefined();
    expect(workflow.publishedBy).toBeUndefined();
  });

  it("includes correct states and transitions in the template", () => {
    const wf = publishingWorkflow();
    const stateNames = wf.states.map((s) => s.name);
    expect(stateNames).toContain("draft");
    expect(stateNames).toContain("in_review");
    expect(stateNames).toContain("published");

    const transitionNames = wf.transitions.map((t) => t.name);
    expect(transitionNames).toContain("submit");
    expect(transitionNames).toContain("publish");
    expect(transitionNames).toContain("reject");
    expect(transitionNames).toContain("unpublish");
  });

  it("adds workflow operations and metadata to OpenAPI", () => {
    const spec = generateOpenApi(defineConfig({ collections: [EditorialPosts], globals: [] }));
    expect(spec.paths["/api/collections/posts/{id}/transitions/{transition}"]?.post).toBeTruthy();
    expect(spec.paths["/api/collections/posts/{id}/workflow-history"]?.get).toBeTruthy();
    expect(spec.components.schemas.posts.properties._workflow.$ref).toBe("#/components/schemas/WorkflowMetadata");
  });
});

describe("simplePublishingWorkflow template", () => {
  it("initializes a document in draft state", () => {
    const doc = initializeWorkflowDocument({ title: "Test" }, simplePublishingWorkflow());
    const workflow = doc.__workflow as WorkflowMetadata;
    expect(workflow.state).toBe("draft");
    expect(workflow.revision).toBe(1);
  });

  it("includes only draft and published states", () => {
    const wf = simplePublishingWorkflow();
    const stateNames = wf.states.map((s) => s.name);
    expect(wf.states).toHaveLength(2);
    expect(stateNames).toContain("draft");
    expect(stateNames).toContain("published");
    expect(wf.states.find((s) => s.name === "published")?.published).toBe(true);
  });

  it("includes only publish and unpublish transitions", () => {
    const wf = simplePublishingWorkflow();
    expect(wf.transitions).toHaveLength(2);
    const publish = wf.transitions.find((t) => t.name === "publish");
    expect(publish?.from).toEqual(["draft", "published"]);
    expect(publish?.to).toBe("published");
    
    const unpublish = wf.transitions.find((t) => t.name === "unpublish");
    expect(unpublish?.from).toBe("published");
    expect(unpublish?.to).toBe("draft");
    expect(unpublish?.unpublish).toBe(true);
  });
});


describe("workflow document visibility", () => {
  const stored = {
    id: "post-live",
    title: "Working draft",
    __published: { title: "Live title" },
    __workflow: { state: "draft", revision: 2, publishedRevision: 1 },
  };

  it("serves the published snapshot to anonymous users and viewers", () => {
    const workflow = publishingWorkflow();
    expect(materializeWorkflowDocument(stored, workflow)?.title).toBe("Live title");
    expect(materializeWorkflowDocument(stored, workflow, makeUser("admin"))?.title).toBe("Working draft");
    expect(materializeWorkflowDocument(stored, workflow, {
      sub: "viewer",
      roles: ["viewer"],
      collection: "users",
    })?.title).toBe("Live title");
  });

  it("does not expose an unpublished draft to a viewer", () => {
    const draft = { id: "draft", title: "Secret", __workflow: { state: "draft", revision: 1 } };
    expect(materializeWorkflowDocument(draft, publishingWorkflow(), {
      sub: "viewer",
      roles: ["viewer"],
      collection: "users",
    })).toBeNull();
  });

  it("keeps published-state docs readable even when the published snapshot is missing", () => {
    const publishedWithoutSnapshot = {
      id: "post-compat",
      title: "Live title",
      __workflow: { state: "published", revision: 3 },
    };
    expect(materializeWorkflowDocument(publishedWithoutSnapshot, publishingWorkflow(), {
      sub: "viewer",
      roles: ["viewer"],
      collection: "users",
    })?.title).toBe("Live title");
  });

  it("keeps legacy published docs queryable through public collection reads", async () => {
    const db = new InMemoryAdapter();
    db.seed("pages", [
      {
        id: "page-about",
        title: "About",
        slug: "about",
      },
      {
        id: "page-draft",
        title: "Draft only",
        slug: "draft-only",
        __workflow: { state: "draft", revision: 1 },
      },
    ]);

    const app = await createDyrectedApp(
      defineConfig({
        collections: [
          defineCollection({
            slug: "pages",
            drafts: true,
            fields: [
              { name: "title", type: "text" },
              { name: "slug", type: "text" },
            ],
          }),
        ],
        globals: [],
        db,
      }),
    );

    const aboutRes = await app.request(
      `/api/collections/pages?where=${encodeURIComponent(JSON.stringify({ slug: { equals: "about" } }))}`,
    );
    const aboutBody = await aboutRes.json();

    expect(aboutRes.status).toBe(200);
    expect(aboutBody.total).toBe(1);
    expect(aboutBody.docs[0].slug).toBe("about");

    const draftRes = await app.request(
      `/api/collections/pages?where=${encodeURIComponent(JSON.stringify({ slug: { equals: "draft-only" } }))}`,
    );
    const draftBody = await draftRes.json();

    expect(draftRes.status).toBe(200);
    expect(draftBody.total).toBe(0);
  });

  it("keeps published-state docs queryable through public collection reads when __published is missing", async () => {
    const db = new InMemoryAdapter();
    db.seed("pages", [
      {
        id: "page-about",
        title: "About",
        slug: "about",
        __workflow: { state: "published", revision: 2 },
      },
    ]);

    const app = await createDyrectedApp(
      defineConfig({
        collections: [
          defineCollection({
            slug: "pages",
            drafts: true,
            fields: [
              { name: "title", type: "text" },
              { name: "slug", type: "text" },
            ],
          }),
        ],
        globals: [],
        db,
      }),
    );

    const aboutRes = await app.request(
      `/api/collections/pages?where=${encodeURIComponent(JSON.stringify({ slug: { equals: "about" } }))}`,
    );
    const aboutBody = await aboutRes.json();

    expect(aboutRes.status).toBe(200);
    expect(aboutBody.total).toBe(1);
    expect(aboutBody.docs[0].slug).toBe("about");
  });
});

describe("saveWorkflowDraft", () => {
  let db: InMemoryAdapter;
  let config: ReturnType<typeof makeConfig>;

  beforeEach(() => {
    db = new InMemoryAdapter();
    config = makeConfig(db);
  });

  it("increments the revision and writes an outbox event", async () => {
    const post = await seedPost(db, "post-1");
    const collection = config.collections[0];

    await saveWorkflowDraft({
      config,
      collection,
      id: "post-1",
      originalDoc: post,
      data: { title: "Updated Title" },
    });

    const updated = await db.findOne({ collection: "posts", id: "post-1" });
    const workflow = updated.__workflow as WorkflowMetadata;
    expect(workflow.revision).toBe(2);
    expect(updated.title).toBe("Updated Title");

    // Outbox event written
    const events = await db.find({ collection: LIFECYCLE_EVENTS_COLLECTION });
    expect(events.total).toBeGreaterThan(0);
    const event = events.docs[0];
    expect(event.name).toBe("revision.created");
    expect(event.status).toBe("pending");
  });

  it("upgrades a legacy published doc into workflow draft mode without breaking the public snapshot", async () => {
    const collection = defineCollection({
      slug: "pages",
      workflow: simplePublishingWorkflow(),
      fields: [
        { name: "title", type: "text" },
        { name: "slug", type: "text" },
      ],
    });
    const legacyConfig = defineConfig({ collections: [collection], globals: [], db });

    await db.create({
      collection: "pages",
      data: {
        id: "page-about",
        title: "About",
        slug: "about",
      },
    });

    const original = await db.findOne({ collection: "pages", id: "page-about" });
    const workflowCollection = legacyConfig.collections[0];

    await saveWorkflowDraft({
      config: legacyConfig,
      collection: workflowCollection,
      id: "page-about",
      originalDoc: original,
      data: { title: "About us", slug: "about" },
    });

    const updated = await db.findOne({ collection: "pages", id: "page-about" });
    expect(updated.title).toBe("About us");
    expect((updated.__published as Record<string, unknown>).title).toBe("About");
    expect(updated.__workflow).toMatchObject({
      state: "draft",
      revision: 2,
      publishedRevision: 1,
    });

    const app = await createDyrectedApp(legacyConfig);
    const publicRes = await app.request(
      `/api/collections/pages?where=${encodeURIComponent(JSON.stringify({ slug: { equals: "about" } }))}`,
    );
    const publicBody = await publicRes.json();

    expect(publicRes.status).toBe(200);
    expect(publicBody.total).toBe(1);
    expect(publicBody.docs[0].title).toBe("About");
  });

  it("returns materialized workflow metadata when updating a legacy published doc through the API", async () => {
    const collection = defineCollection({
      slug: "pages",
      drafts: true,
      fields: [
        { name: "title", type: "text" },
        { name: "slug", type: "text" },
      ],
    });
    const app = await createDyrectedApp(
      defineConfig({
        collections: [collection],
        globals: [],
        db,
      }),
    );

    await db.create({
      collection: "pages",
      data: {
        id: "page-about",
        title: "About",
        slug: "about",
      },
    });

    const res = await app.request("/api/collections/pages/page-about", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "About us" }),
    });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.title).toBe("About");
    // The response is the published copy, so its metadata describes that copy.
    expect(body._workflow).toMatchObject({
      state: "published",
      revision: 1,
      publishedRevision: 1,
    });
  });
});

describe("createWorkflowDocument", () => {
  let db: InMemoryAdapter;
  let config: ReturnType<typeof makeConfig>;

  beforeEach(() => {
    db = new InMemoryAdapter();
    config = makeConfig(db);
  });

  it("creates a doc in draft state with revision 1 and an outbox event", async () => {
    const collection = config.collections[0];
    const rawData = { title: "Brand New" };
    const initializedData = initializeWorkflowDocument(rawData, publishingWorkflow());
    const { doc } = await createWorkflowDocument({
      config,
      collection,
      data: initializedData,
    });

    const workflow = doc.__workflow as WorkflowMetadata;
    expect(workflow.state).toBe("draft");
    expect(workflow.revision).toBe(1);

    const events = await db.find({ collection: LIFECYCLE_EVENTS_COLLECTION });
    expect(events.total).toBe(1);
    expect(events.docs[0].name).toBe("revision.created");
  });
});

describe("transitionWorkflow", () => {
  let db: InMemoryAdapter;
  let config: ReturnType<typeof makeConfig>;

  beforeEach(() => {
    db = new InMemoryAdapter();
    config = makeConfig(db);
  });

  it("editor can submit a draft for review", async () => {
    await seedPost(db, "post-1");
    const collection = config.collections[0];
    const editor = makeUser("editor");

    const result = await transitionWorkflow({
      config,
      collection,
      id: "post-1",
      transitionName: "submit",
      user: editor,
      req: { query: {}, headers: {} },
    });

    const workflow = result.__workflow as WorkflowMetadata;
    expect(workflow.state).toBe("in_review");

    // History entry created
    const history = await db.find({ collection: WORKFLOW_HISTORY_COLLECTION });
    expect(history.total).toBe(1);
    expect(history.docs[0].from).toBe("draft");
    expect(history.docs[0].to).toBe("in_review");
  });

  it("editor cannot publish directly (lacks capability)", async () => {
    await seedPost(db, "post-2");
    // Move to in_review first using a publisher
    const collection = config.collections[0];
    await transitionWorkflow({
      config,
      collection,
      id: "post-2",
      transitionName: "submit",
      user: makeUser("editor"),
      req: { query: {}, headers: {} },
    });

    // Now editor tries to publish — should be denied
    const editor = makeUser("editor");
    await expect(
      transitionWorkflow({
        config,
        collection,
        id: "post-2",
        transitionName: "publish",
        user: editor,
        req: { query: {}, headers: {} },
      }),
    ).rejects.toThrow(/not permitted|403|permission/i);
  });

  it("publisher can publish a submitted doc — promotes __published snapshot", async () => {
    await seedPost(db, "post-3");
    const collection = config.collections[0];
    const editor = makeUser("editor");
    const publisher = makeUser("publisher");

    await transitionWorkflow({
      config,
      collection,
      id: "post-3",
      transitionName: "submit",
      user: editor,
      req: { query: {}, headers: {} },
    });
    const result = await transitionWorkflow({
      config,
      collection,
      id: "post-3",
      transitionName: "publish",
      user: publisher,
      req: { query: {}, headers: {} },
    });

    const workflow = result.__workflow as WorkflowMetadata;
    expect(workflow.state).toBe("published");
    expect(workflow.publishedRevision).toBe(1);
    expect(workflow.publishedAt).toBeTruthy();
    expect(workflow.publishedBy).toBe(publisher.sub);

    // __published snapshot present
    const stored = await db.findOne({ collection: "posts", id: "post-3" });
    expect(stored.__published).toBeTruthy();
    expect((stored.__published as any).title).toBe("Hello");
  });

  it("publisher can reject and the state returns to draft", async () => {
    await seedPost(db, "post-4");
    const collection = config.collections[0];
    await transitionWorkflow({
      config,
      collection,
      id: "post-4",
      transitionName: "submit",
      user: makeUser("editor"),
      req: { query: {}, headers: {} },
    });

    const result = await transitionWorkflow({
      config,
      collection,
      id: "post-4",
      transitionName: "reject",
      user: makeUser("publisher"),
      comment: "Needs more detail.",
      req: { query: {}, headers: {} },
    });

    const workflow = result.__workflow as WorkflowMetadata;
    expect(workflow.state).toBe("draft");

    const history = await db.find({ collection: WORKFLOW_HISTORY_COLLECTION });
    const rejectEntry = history.docs.find((h: any) => h.transition === "reject");
    expect(rejectEntry).toBeTruthy();
    expect(rejectEntry!.comment).toBe("Needs more detail.");
  });

  it("unpublish clears the __published snapshot and moves back to draft", async () => {
    await seedPost(db, "post-5");
    const collection = config.collections[0];
    const editor = makeUser("editor");
    const publisher = makeUser("publisher");

    await transitionWorkflow({
      config,
      collection,
      id: "post-5",
      transitionName: "submit",
      user: editor,
      req: { query: {}, headers: {} },
    });
    await transitionWorkflow({
      config,
      collection,
      id: "post-5",
      transitionName: "publish",
      user: publisher,
      req: { query: {}, headers: {} },
    });
    const result = await transitionWorkflow({
      config,
      collection,
      id: "post-5",
      transitionName: "unpublish",
      user: publisher,
      req: { query: {}, headers: {} },
    });

    const workflow = result.__workflow as WorkflowMetadata;
    expect(workflow.state).toBe("draft");
    const stored = await db.findOne({ collection: "posts", id: "post-5" });
    expect(stored.__published).toBeNull();
  });

  it("rejects a stale transition when expectedRevision does not match", async () => {
    await seedPost(db, "post-6");
    const collection = config.collections[0];

    await expect(
      transitionWorkflow({
        config,
        collection,
        id: "post-6",
        transitionName: "submit",
        user: makeUser("editor"),
        expectedRevision: 99, // wrong
        req: { query: {}, headers: {} },
      }),
    ).rejects.toThrow(/changed since it was loaded|stale|revision/i);
  });

  it("leaves the document unchanged when a transition is rejected (atomic guarantee)", async () => {
    await seedPost(db, "post-7");
    const collection = config.collections[0];

    // Attempt a forbidden transition
    try {
      await transitionWorkflow({
        config,
        collection,
        id: "post-7",
        transitionName: "publish",
        user: makeUser("editor"), // no publish capability
        req: { query: {}, headers: {} },
      });
    } catch {
      // expected
    }

    const stored = await db.findOne({ collection: "posts", id: "post-7" });
    const workflow = stored.__workflow as WorkflowMetadata;
    expect(workflow.state).toBe("draft"); // unchanged
    const history = await db.find({ collection: WORKFLOW_HISTORY_COLLECTION });
    expect(history.total).toBe(0); // no history written
  });

  it("emits a workflow.transitioned outbox event on every successful transition", async () => {
    await seedPost(db, "post-8");
    const collection = config.collections[0];

    await transitionWorkflow({
      config,
      collection,
      id: "post-8",
      transitionName: "submit",
      user: makeUser("editor"),
      req: { query: {}, headers: {} },
    });

    const events = await db.find({ collection: LIFECYCLE_EVENTS_COLLECTION });
    const transitioned = events.docs.find((e: any) => e.name === "workflow.transitioned");
    expect(transitioned).toBeTruthy();
    expect(transitioned!.payload.transition).toBe("submit");
  });

  it("emits an entry.published event when the doc enters the published state", async () => {
    await seedPost(db, "post-9");
    const collection = config.collections[0];

    await transitionWorkflow({
      config,
      collection,
      id: "post-9",
      transitionName: "submit",
      user: makeUser("editor"),
      req: { query: {}, headers: {} },
    });
    await transitionWorkflow({
      config,
      collection,
      id: "post-9",
      transitionName: "publish",
      user: makeUser("publisher"),
      req: { query: {}, headers: {} },
    });

    const events = await db.find({ collection: LIFECYCLE_EVENTS_COLLECTION });
    const published = events.docs.find((e: any) => e.name === "entry.published");
    expect(published).toBeTruthy();
    expect(published!.collection).toBe("posts");
  });

  it("collections without workflow are unaffected (backward compat)", async () => {
    // Plain collection, no workflow
    const plain = defineCollection({
      slug: "plain",
      fields: [{ name: "title", type: "text" }],
    });
    const plainConfig = defineConfig({ collections: [plain], globals: [], db });
    await db.create({ collection: "plain", data: { id: "p-1", title: "Hello" } });

    // Reading back a plain doc should have no __workflow
    const doc = await db.findOne({ collection: "plain", id: "p-1" });
    expect(doc.__workflow).toBeUndefined();

    // No lifecycle events from plain collection operations
    const events = await db.find({ collection: LIFECYCLE_EVENTS_COLLECTION });
    expect(events.total).toBe(0);
  });
});

describe("dispatchPendingLifecycleEvents", () => {
  let db: InMemoryAdapter;
  let config: ReturnType<typeof makeConfig>;

  beforeEach(() => {
    db = new InMemoryAdapter();
    config = makeConfig(db);
  });

  it("calls registered handlers and marks events delivered", async () => {
    // Seed a pending event directly
    const handler = vi.fn().mockResolvedValue(undefined);
    const configWithHandler = {
      ...config,
      events: {
        handlers: [handler],
        maxAttempts: 3,
        retryDelayMs: 100,
      },
    };

    await db.create({
      collection: LIFECYCLE_EVENTS_COLLECTION,
      data: {
        id: "evt-1",
        name: "revision.created",
        collection: "posts",
        documentId: "p1",
        status: "pending",
        attempts: 0,
        payload: { collection: "posts", documentId: "p1", revision: 1 },
        occurredAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        nextAttemptAt: new Date().toISOString(),
      },
    });

    const dispatched = await dispatchPendingLifecycleEvents(configWithHandler as any, 50);

    expect(dispatched).toBe(1);
    expect(handler).toHaveBeenCalledOnce();

    const events = await db.find({ collection: LIFECYCLE_EVENTS_COLLECTION });
    expect(events.docs[0].status).toBe("delivered");
  });

  it("increments attempt count and retries on handler failure", async () => {
    const handler = vi.fn().mockRejectedValue(new Error("webhook down"));
    const configWithHandler = {
      ...config,
      events: {
        handlers: [handler],
        maxAttempts: 3,
        retryDelayMs: 100,
      },
    };

    await db.create({
      collection: LIFECYCLE_EVENTS_COLLECTION,
      data: {
        id: "evt-2",
        name: "revision.created",
        collection: "posts",
        documentId: "p1",
        status: "pending",
        attempts: 0,
        payload: { collection: "posts", documentId: "p1", revision: 1 },
        occurredAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        nextAttemptAt: new Date().toISOString(),
      },
    });

    await dispatchPendingLifecycleEvents(configWithHandler as any, 50);

    const events = await db.find({ collection: LIFECYCLE_EVENTS_COLLECTION });
    const event = events.docs[0];
    expect(event.status).toBe("failed"); // transitioned to failed status first
    expect(event.attempts).toBe(1);
  });

  it("preserves stable event IDs across retries (no duplicate IDs)", async () => {
    const eventId = "stable-evt-id";
    await db.create({
      collection: LIFECYCLE_EVENTS_COLLECTION,
      data: {
        id: eventId,
        name: "revision.created",
        collection: "posts",
        documentId: "p1",
        status: "pending",
        attempts: 0,
        payload: { collection: "posts", documentId: "p1", revision: 1 },
        occurredAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        nextAttemptAt: new Date().toISOString(),
      },
    });

    // No handlers configured — event should stay with same ID
    await dispatchPendingLifecycleEvents(config, 50);

    const stored = await db.findOne({ collection: LIFECYCLE_EVENTS_COLLECTION, id: eventId });
    expect(stored).not.toBeNull();
    expect(stored.id).toBe(eventId);
  });

  it("does not process events whose nextAttemptAt is in the future", async () => {
    const futureDate = new Date(Date.now() + 60_000).toISOString();
    await db.create({
      collection: LIFECYCLE_EVENTS_COLLECTION,
      data: {
        id: "evt-future",
        name: "revision.created",
        collection: "posts",
        documentId: "p1",
        status: "pending",
        attempts: 1,
        payload: {},
        occurredAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        nextAttemptAt: futureDate,
      },
    });

    const dispatched = await dispatchPendingLifecycleEvents(config, 50);
    expect(dispatched).toBe(0);
  });

  it("does not retry events that exhausted maxAttempts", async () => {
    const handler = vi.fn();
    const exhaustedConfig = { ...config, events: { handlers: [handler], maxAttempts: 3 } };
    await db.create({
      collection: LIFECYCLE_EVENTS_COLLECTION,
      data: {
        id: "evt-exhausted",
        name: "revision.created",
        collection: "posts",
        documentId: "p1",
        status: "failed",
        attempts: 3,
        payload: {},
        occurredAt: new Date().toISOString(),
      },
    });

    expect(await dispatchPendingLifecycleEvents(exhaustedConfig, 50)).toBe(0);
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("locked states and separate approvers", () => {
  const workflow = definePublishingWorkflow({
    editors: ["writer"],
    publishers: ["approver"],
    lockDuringReview: true,
    requireAnotherApprover: true,
  });
  const collection = defineCollection({ slug: "articles", workflow, fields: [{ name: "title", type: "text" }] });
  const writer = { sub: "writer-1", email: "w@test.com", roles: ["writer"], collection: "users" };
  const approver = { sub: "approver-1", email: "a@test.com", roles: ["approver"], collection: "users" };
  // Holds both roles, so only the four-eyes rule stands in the way.
  const both = { sub: "both-1", email: "b@test.com", roles: ["writer", "approver"], collection: "users" };

  async function submitted(author: typeof writer) {
    const db = new InMemoryAdapter();
    const config = defineConfig({ collections: [collection], globals: [], db });
    const { doc } = await createWorkflowDocument({
      config,
      collection,
      data: initializeWorkflowDocument({ title: "Draft" }, workflow),
      user: author,
    });
    const move = (transitionName: string, user: typeof writer) =>
      transitionWorkflow({ config, collection, id: doc.id, transitionName, user, comment: "ok", req: {} as never });
    await move("submit", author);
    const stored = async () => (await db.findOne({ collection: "articles", id: doc.id }))!;
    return { move, stored };
  }

  it("does not let someone approve what they wrote, even with the capability", async () => {
    const { move, stored } = await submitted(both);
    const doc = await stored();
    const meta = doc.__workflow as WorkflowMetadata;

    expect(availableWorkflowTransitions(workflow, meta.state, both, meta).map((t) => t.name)).not.toContain("publish");
    await expect(move("publish", both)).rejects.toMatchObject({ statusCode: 403 });
    await expect(move("publish", approver)).resolves.toBeTruthy();
    expect(((await stored()).__workflow as WorkflowMetadata).contributors).toEqual([]);
  });

  it("reports the lock while in review and not once sent back", async () => {
    const { move, stored } = await submitted(writer);
    expect(workflowLockMessage(await stored(), workflow)).toContain("In review");

    await move("reject", approver);
    expect(workflowLockMessage(await stored(), workflow)).toBeUndefined();
  });

  it("hides who worked on an entry from readers", () => {
    const visible = materializeWorkflowDocument(
      {
        id: "1",
        __published: { title: "Live" },
        __workflow: { state: "published", revision: 2, contributors: ["writer-1"], movedBy: "approver-1" },
      },
      workflow,
    );
    expect(visible?._workflow).not.toHaveProperty("contributors");
    expect(visible?._workflow).not.toHaveProperty("movedBy");
  });
});

describe("resolveActorNames", () => {
  it("uses the person's name, and their email when they have none", async () => {
    const db = new InMemoryAdapter();
    await db.create({ collection: "users", data: { id: "u1", name: "Ada Owner", email: "ada@test.com" } });
    await db.create({ collection: "users", data: { id: "u2", email: "wale@test.com" } });
    const users = defineCollection({ slug: "users", auth: true, fields: [] });

    const names = await resolveActorNames(defineConfig({ collections: [users], globals: [], db }), ["u1", "u2", "gone", null]);

    expect(Object.fromEntries(names)).toEqual({ u1: "Ada Owner", u2: "wale@test.com" });
  });
});

describe("reading the published version", () => {
  it("sends the live copy, not the working one, and nothing before the first publish", async () => {
    const db = new InMemoryAdapter();
    const config = makeConfig(db);
    const service = new CollectionService(EditorialPosts);
    const scope = { config, user: makeUser("publisher"), req: undefined, overrideAccess: false } as never;
    await db.create({
      collection: "posts",
      data: { id: "new", title: "Draft", __workflow: { state: "draft", revision: 1 } },
    });
    await db.create({
      collection: "posts",
      data: {
        id: "live",
        title: "Edited",
        __workflow: { state: "draft", revision: 3, publishedRevision: 2 },
        __published: { title: "On the site" },
      },
    });

    expect((await service.publishedVersion({ id: "new" }, scope)).published).toBeNull();
    expect((await service.publishedVersion({ id: "live" }, scope)).published).toMatchObject({ title: "On the site" });
  });
});

describe("the metadata sent with a published copy", () => {
  it("describes that copy, not the newer draft", () => {
    const stored = {
      id: "p1",
      title: "Working draft",
      __published: { title: "Live title" },
      __workflow: { state: "draft", revision: 3, publishedRevision: 2 },
    };
    expect(materializeWorkflowDocument(stored, publishingWorkflow())).toMatchObject({
      title: "Live title",
      _workflow: { state: "published", revision: 2 },
    });
  });
});
