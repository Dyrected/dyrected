import { describe, expect, it } from "vitest";
import { defineConfig, defineCollection, definePublishingWorkflow } from "../index.js";
import { createDyrectedApp } from "../app.js";
import { InMemoryAdapter } from "../conformance/memory-adapter.js";
import { validateBlockFields, assertValidBlockFields } from "../utils/validate-blocks.js";
import { ServiceError } from "../services/errors.js";
import { transitionWorkflow } from "../workflows.js";

const heroBlock = {
  slug: "hero",
  labels: { singular: "Hero", plural: "Heroes" },
  fields: [
    { name: "heading", type: "text" as const, label: "Heading", required: true },
    { name: "showCta", type: "boolean" as const, label: "Show CTA" },
    {
      name: "cta",
      type: "url" as const,
      label: "CTA Link",
      required: true,
      admin: { condition: "showCta == true" },
    },
    {
      name: "adminOnly",
      type: "text" as const,
      label: "Admin note",
      required: true,
      admin: { condition: (ctx: any) => Boolean(ctx?.user?.roles?.includes("admin")) },
    },
  ],
};

describe("validateBlockFields", () => {
  const fields = [
    {
      name: "body",
      type: "blocks" as const,
      label: "Body",
      blockReferences: ["hero"],
    },
  ];

  it("validates required fields inside blocks referenced via blockReferences", () => {
    const errors = validateBlockFields(
      fields as any,
      { body: [{ blockType: "hero", heading: "", showCta: false }] },
      { blocks: [heroBlock] as any, user: { roles: ["editor"] } },
    );
    expect(errors).toEqual([{ field: "body.0.heading", message: "Heading is required" }]);
  });

  it("skips required fields hidden by admin.condition (string and function)", () => {
    expect(
      validateBlockFields(
        fields as any,
        { body: [{ blockType: "hero", heading: "Welcome", showCta: false }] },
        { blocks: [heroBlock] as any, user: { roles: ["editor"] } },
      ),
    ).toEqual([]);

    const withCta = validateBlockFields(
      fields as any,
      { body: [{ blockType: "hero", heading: "Welcome", showCta: true, cta: { type: "custom", url: "" } }] },
      { blocks: [heroBlock] as any, user: { roles: ["editor"] } },
    );
    expect(withCta).toEqual([{ field: "body.0.cta", message: "CTA Link is required" }]);
  });

  it("throws a 400 ServiceError with field errors from assertValidBlockFields", () => {
    try {
      assertValidBlockFields(
        fields as any,
        { body: [{ blockType: "hero", heading: "" }] },
        { blocks: [heroBlock] as any },
      );
      expect.fail("expected ServiceError");
    } catch (err) {
      expect(err).toBeInstanceOf(ServiceError);
      const se = err as ServiceError;
      expect(se.statusCode).toBe(400);
      expect(se.body.code).toBe("VALIDATION_ERROR");
      expect(se.body.errors).toEqual([{ field: "body.0.heading", message: "Heading is required" }]);
    }
  });
});

describe("server-side block validation on HTTP API", () => {
  it("rejects invalid block fields on create and block-touching update for non-workflow collections", async () => {
    const db = new InMemoryAdapter();
    const config = defineConfig({
      db,
      blocks: [heroBlock as any],
      collections: [
        defineCollection({
          slug: "pages",
          access: { read: true, create: true, update: true },
          fields: [
            { name: "title", type: "text", required: true },
            { name: "body", type: "blocks", blockReferences: ["hero"] },
          ],
        }),
      ],
    });
    const app = await createDyrectedApp(config);

    // Invalid create -> 400 with structured field errors
    const badCreate = await app.request("/api/collections/pages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Home",
        body: [{ blockType: "hero", heading: "", showCta: false }],
      }),
    });
    expect(badCreate.status).toBe(400);
    const badBody = (await badCreate.json()) as any;
    expect(badBody.code).toBe("VALIDATION_ERROR");
    expect(badBody.errors).toEqual([{ field: "body.0.heading", message: "Heading is required" }]);
    expect((await db.find({ collection: "pages" })).docs).toHaveLength(0);

    // Valid create -> 201
    const goodCreate = await app.request("/api/collections/pages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Home",
        body: [{ blockType: "hero", heading: "Hello", showCta: false }],
      }),
    });
    expect(goodCreate.status).toBe(201);
    const created = (await goodCreate.json()) as any;

    // Seed an invalid block directly in DB to simulate legacy data
    db.seed("pages", [{ id: "legacy-1", title: "Legacy", body: [{ blockType: "hero", heading: "" }] }]);

    // Partial update not touching body still succeeds
    const titlePatch = await app.request("/api/collections/pages/legacy-1", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Legacy Updated" }),
    });
    expect(titlePatch.status).toBe(200);

    // Update touching body with invalid block -> 400
    const badPatch = await app.request(`/api/collections/pages/${created.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: [{ blockType: "hero", heading: "" }] }),
    });
    expect(badPatch.status).toBe(400);
  });

  it("allows invalid blocks in workflow drafts and rejects them when publishing", async () => {
    const db = new InMemoryAdapter();
    const config = defineConfig({
      db,
      blocks: [heroBlock as any],
      collections: [
        defineCollection({
          slug: "articles",
          access: { read: true, create: true, update: true },
          workflow: definePublishingWorkflow({
            editors: ["editor"],
            publishers: ["admin"],
          }),
          fields: [
            { name: "title", type: "text", required: true },
            { name: "body", type: "blocks", blockReferences: ["hero"] },
          ],
        }),
      ],
    });
    const app = await createDyrectedApp(config);

    // Create draft with invalid block -> allowed (201)
    const draftRes = await app.request("/api/collections/articles", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Draft Article",
        body: [{ blockType: "hero", heading: "" }],
      }),
    });
    expect(draftRes.status).toBe(201);
    const draft = (await db.find({ collection: "articles" })).docs[0] as any;
    expect(draft).toBeTruthy();

    // Update draft with invalid block -> allowed (200)
    const updateRes = await app.request(`/api/collections/articles/${draft.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Draft Article v2" }),
    });
    expect(updateRes.status).toBe(200);

    // Move draft -> in_review (non-published state) -> allowed
    const adminUser = { sub: "u_admin", roles: ["admin"] } as any;
    const req = { headers: new Headers(), url: "http://localhost/api" } as any;
    await transitionWorkflow({
      config,
      collection: config.collections![0] as any,
      id: draft.id,
      transitionName: "submit",
      user: adminUser,
      req,
    });

    // Move in_review -> published with empty required heading -> rejected with 400
    await expect(
      transitionWorkflow({
        config,
        collection: config.collections![0] as any,
        id: draft.id,
        transitionName: "publish",
        user: adminUser,
        req,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      body: {
        code: "VALIDATION_ERROR",
        errors: [
          { field: "body.0.heading", message: "Heading is required" },
          { field: "body.0.adminOnly", message: "Admin note is required" },
        ],
      },
    });
  });
});
