import { describe, expect, it } from "vitest";
import { collectPreviewUrlValidationIssues } from "../utils/declarative-hooks.js";
import { PopulationService } from "../services/population.service.js";
import { materializeWorkflowDocument, simplePublishingWorkflow } from "../workflows.js";
import { InMemoryAdapter } from "../conformance/memory-adapter.js";

const previewUrl = '(_workflow.publishedRevision ? "/" + slug : "/preview")';
const slugField = { name: "slug", type: "text" as const };

describe("previewUrl and publish state", () => {
  it.each([{ drafts: true }, { workflow: simplePublishingWorkflow() }])(
    "allows _workflow on a collection with %o",
    (setup) => {
      const issues = collectPreviewUrlValidationIssues({
        collections: [{ slug: "pages", ...setup, fields: [slugField], admin: { previewUrl } }],
      });
      expect(issues).toEqual([]);
    },
  );

  it("names the setting to turn on when a collection has no publish state", () => {
    const issues = collectPreviewUrlValidationIssues({
      collections: [{ slug: "pages", fields: [slugField], admin: { previewUrl } }],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain("drafts: true");
  });

  it.each(["/blog/{slug}", "slug +"])("reports the syntax error in %s instead of throwing", (bad) => {
    const issues = collectPreviewUrlValidationIssues({
      collections: [{ slug: "pages", fields: [slugField], admin: { previewUrl: bad } }],
    });
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain("invalid syntax");
  });

  it("links to the published address while a new slug is still a draft", async () => {
    const db = new InMemoryAdapter();
    db.seed("pages", [
      {
        id: "1",
        slug: "privacy-policy",
        __published: { slug: "privacy" },
        __workflow: { state: "draft", revision: 3, publishedRevision: 2 },
      },
    ]);
    const collections = [
      { slug: "pages", workflow: simplePublishingWorkflow(), fields: [slugField], admin: { previewUrl } },
    ];

    const result = await new PopulationService(db, collections, null).populate({
      data: { link: { type: "internal", relationTo: "pages", value: "1" } },
      fields: [{ name: "link", type: "url" }],
    });

    expect(result.link.url).toBe("/privacy");
  });

  it("treats content from before drafts were turned on as published", () => {
    const legacy = materializeWorkflowDocument({ id: "1", slug: "privacy" }, simplePublishingWorkflow());
    expect((legacy?._workflow as { publishedRevision?: number }).publishedRevision).toBe(1);
  });

  it.each([
    ["published", { state: "published", revision: 2, publishedRevision: 2 }, "/privacy"],
    ["from before drafts", undefined, "/privacy"],
    // A link is stored and served as it is, so it names where the page will be, never the preview route.
    ["not published yet", { state: "draft", revision: 1 }, "/privacy"],
  ])("resolves an internal link to a page that is %s", async (_label, __workflow, url) => {
    const db = new InMemoryAdapter();
    db.seed("pages", [{ id: "1", slug: "privacy", ...(__workflow ? { __workflow } : {}) }]);
    const collections = [
      { slug: "pages", workflow: simplePublishingWorkflow(), fields: [slugField], admin: { previewUrl } },
    ];

    const result = await new PopulationService(db, collections, null).populate({
      data: { link: { type: "internal", relationTo: "pages", value: "1" } },
      fields: [{ name: "link", type: "url" }],
    });

    expect(result.link.url).toBe(url);
  });
});
