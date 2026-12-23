import { HTTPException } from "hono/http-exception";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createDyrectedApp } from "../app.js";
import { signCollectionToken } from "../auth/token.js";
import { defineCollection, defineGlobal } from "../index.js";
import { createServerClient } from "../server-client.js";
import type { DyrectedConfig } from "../types/index.js";
import { InMemoryAdapter } from "./mocks.js";

const ANSWER = "Pro is {{ globals.pricing.pro }}. Code: {{ vault.code | default('hidden') }}.";

async function setup(extra: { collections?: ReturnType<typeof defineCollection>[] } = {}) {
  const db = new InMemoryAdapter();
  const beforeRead = vi.fn();
  const config = {
    db,
    collections: [
      defineCollection({
        slug: "faqs",
        fields: [
          { name: "question", type: "text" },
          { name: "contact", type: "email" },
          { name: "body", type: "richText" },
          { name: "rows", type: "array", fields: [{ name: "limit", type: "text" }] },
          { name: "extra", type: "json" },
          { name: "blocks", type: "blocks", blocks: [{ slug: "note", fields: [{ name: "text", type: "textarea" }] }] },
          { name: "related", type: "relationship", relationTo: "faqs" },
        ],
      }),
      ...(extra.collections ?? []),
    ],
    globals: [
      defineGlobal({
        slug: "pricing",
        hooks: { beforeRead: [beforeRead] },
        fields: [
          { name: "pro", type: "text" },
          { name: "cost", type: "text", access: { read: ({ user }: any) => Boolean(user) } },
          { name: "note", type: "text" },
          { name: "link", type: "text" },
        ],
      }),
      defineGlobal({
        slug: "vault",
        access: { read: ({ user }: any) => Boolean(user) },
        fields: [{ name: "code", type: "text" }],
      }),
    ],
  } as unknown as DyrectedConfig;

  await db.updateGlobal({
    slug: "pricing",
    data: { pro: "$99", cost: "$7", note: "[{{ vault.code }}]", link: "javascript:alert(1)" },
  });
  await db.updateGlobal({ slug: "vault", data: { code: "1234" } });
  db.seed("faqs", [
    { id: "a", question: ANSWER, contact: "{{ pricing.pro }}", related: "b" },
    {
      id: "b",
      question: "{{ pricing.cost }}|{{ pricing.note }}",
      body: '<p>{{ pricing.pro }} <a href="{{ pricing.link }}">x</a></p>',
      rows: [{ limit: "{{ pricing.pro }}" }],
      extra: [{ limit: "{{ pricing.pro }}" }],
      blocks: [{ blockType: "note", text: "{{ pricing.pro }}" }],
    },
  ]);

  return { app: await createDyrectedApp(config), server: createServerClient(config), db, beforeRead };
}

const user = { sub: "u1", collection: "users", roles: [] };

describe("?interpolate=true", () => {
  it("returns the stored text unless asked", async () => {
    const { app, beforeRead } = await setup();
    const doc = await (await app.request("/api/collections/faqs/a")).json();
    expect(doc.question).toBe(ANSWER);
    expect(beforeRead).not.toHaveBeenCalled();
  });

  it("fills placeholders in one document and its populated relationships", async () => {
    const { app } = await setup();
    const doc = await (await app.request("/api/collections/faqs/a?interpolate=true&depth=1")).json();
    expect(doc.question).toBe("Pro is $99. Code: hidden.");
    expect(doc.contact).toBe("{{ pricing.pro }}");
    expect(doc.related).toMatchObject({
      rows: [{ limit: "$99" }],
      extra: [{ limit: "$99" }],
      blocks: [{ text: "$99" }],
    });
    expect(doc.related.body).toContain("$99");
    expect(doc.related.body).not.toContain("javascript:");
  });

  it("never shows what the reader cannot read, directly or through another global", async () => {
    const { app } = await setup();
    const doc = await (await app.request("/api/collections/faqs/b?interpolate=true")).json();
    expect(doc.question).toBe("|[]");
  });

  it("shows protected values to a reader who may read them", async () => {
    const { server } = await setup();
    const doc = await server.collection("faqs").findOne("b", { interpolate: true }, { user });
    expect(doc.question).toBe("$7|[1234]");
  });

  it("reads each global once for a whole page of documents, and stores nothing", async () => {
    const { app, db, beforeRead } = await setup();
    const result = await (await app.request("/api/collections/faqs?interpolate=true&depth=0")).json();
    expect(result.docs.map((doc: any) => doc.question)).toContain("Pro is $99. Code: hidden.");
    expect(beforeRead).toHaveBeenCalledTimes(1);
    expect((await db.findOne({ collection: "faqs", id: "a" }))?.question).toBe(ANSWER);
  });

  it("fills placeholders when reading a global", async () => {
    const { app, server } = await setup();
    const global = await (await app.request("/api/globals/pricing?interpolate=true")).json();
    expect(global.note).toBe("[]");
    expect((await server.global("pricing").get({ interpolate: true }, { user })).note).toBe("[1234]");
  });

  it("reads globals that come from the synced schema over HTTP", async () => {
    const db = new InMemoryAdapter();
    const app = await createDyrectedApp({
      db,
      collections: [],
      globals: [],
      onSchemaFetch: async () => ({
        collections: [{ slug: "faqs", fields: [{ name: "q", type: "text" }] }],
        globals: [{ slug: "pricing", fields: [{ name: "pro", type: "text" }] }],
      }),
    } as unknown as DyrectedConfig);
    await db.updateGlobal({ slug: "pricing", data: { pro: "$99" } });
    db.seed("faqs", [{ id: "a", q: "{{ pricing.pro }}" }]);

    expect((await (await app.request("/api/collections/faqs/a?interpolate=true")).json()).q).toBe("$99");
    expect((await (await app.request("/api/collections/faqs?interpolate=true")).json()).docs[0].q).toBe("$99");
  });

  it("renders the fallback when a global's hook refuses the reader, and keeps other errors", async () => {
    const refusing = (status: number) =>
      defineGlobal({
        slug: `refuses${status}`,
        hooks: {
          beforeRead: [
            () => {
              throw new HTTPException(status as 403, { message: "no" });
            },
          ],
        },
        fields: [{ name: "v", type: "text" }],
      });
    const db = new InMemoryAdapter();
    const app = await createDyrectedApp({
      db,
      collections: [defineCollection({ slug: "faqs", fields: [{ name: "q", type: "text" }] })],
      globals: [refusing(401), refusing(403), refusing(500)],
    } as unknown as DyrectedConfig);
    db.seed("faqs", [
      { id: "a", q: "[{{ refuses401.v }}][{{ refuses403.v | default('x') }}]" },
      { id: "b", q: "{{ refuses500.v }}" },
    ]);

    expect((await (await app.request("/api/collections/faqs/a?interpolate=true")).json()).q).toBe("[][x]");
    expect((await app.request("/api/collections/faqs/b?interpolate=true")).status).toBe(500);
  });

  it("does not read another project's global", async () => {
    const db = new InMemoryAdapter();
    const config = {
      db,
      collections: [defineCollection({ slug: "faqs", projectId: "one", fields: [{ name: "q", type: "text" }] })],
      globals: [defineGlobal({ slug: "theirs", projectId: "two", fields: [{ name: "v", type: "text" }] })],
    } as unknown as DyrectedConfig;
    await db.updateGlobal({ slug: "theirs", data: { v: "leak" } });
    db.seed("faqs", [{ id: "a", q: "[{{ globals.theirs.v }}]" }]);
    const server = createServerClient(config, { projectId: "one" });
    expect((await server.collection("faqs").findOne("a", { interpolate: true })).q).toBe("[]");
  });
});

describe("POST /api/preview-interpolate", () => {
  beforeAll(() => {
    process.env.DYRECTED_JWT_SECRET = "preview-interpolate-test-secret-32-chars";
  });

  const draft = { question: ANSWER, contact: "{{ pricing.pro }}" };

  async function post(app: Awaited<ReturnType<typeof setup>>["app"], body: unknown, token?: string) {
    return app.request("/api/preview-interpolate", {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
  }

  // A token is only honoured for a user that exists in an auth collection.
  async function setupSignedIn() {
    const context = await setup({
      collections: [defineCollection({ slug: "users", auth: true, fields: [] })],
    });
    context.db.seed("users", [{ id: "u1", email: "editor@example.com" }]);
    const token = await signCollectionToken({ sub: "u1", email: "editor@example.com", collection: "users" });
    return { ...context, token };
  }

  it("fills a draft as the signed-in editor, and stores nothing", async () => {
    const { app, db, token } = await setupSignedIn();
    const res = await post(app, { collectionSlug: "faqs", data: draft }, token);
    expect(await res.json()).toEqual({
      data: { question: "Pro is $99. Code: 1234.", contact: "{{ pricing.pro }}" },
    });
    expect((await db.find({ collection: "faqs" })).docs).toHaveLength(2);
  });

  it("refuses a visitor, an unknown collection and a body without a draft", async () => {
    const { app, token } = await setupSignedIn();
    expect((await post(app, { collectionSlug: "faqs", data: draft })).status).toBe(401);
    expect((await post(app, { collectionSlug: "nope", data: draft }, token)).status).toBe(404);
    for (const body of [{}, { collectionSlug: "faqs" }, { collectionSlug: "faqs", data: [] }]) {
      expect((await post(app, body, token)).status).toBe(400);
    }
  });
});
