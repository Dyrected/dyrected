import { afterEach, describe, it, expect, vi } from "vitest";
import {
  generateTypes,
  flattenFields,
  collectComponentKeys,
  fetchRemoteSchema,
} from "../type-generator.js";

describe("fetchRemoteSchema", () => {
  afterEach(() => vi.unstubAllGlobals());

  const respond = (body: unknown, ok = true) =>
    vi.fn().mockResolvedValue({ ok, statusText: ok ? "OK" : "Unauthorized", json: async () => body });

  it("sends the token as a bearer header and returns the full schema", async () => {
    const fetchMock = respond({ collections: [{ slug: "posts", fields: [] }], globals: [] });
    vi.stubGlobal("fetch", fetchMock);

    const schema = await fetchRemoteSchema("http://localhost:3000/", "tok");

    expect(fetchMock).toHaveBeenCalledWith("http://localhost:3000/api/schemas", {
      headers: { Authorization: "Bearer tok" },
    });
    expect(schema.collections[0].slug).toBe("posts");
  });

  it("sends no auth header without a token", async () => {
    const fetchMock = respond({ collections: [], globals: [] });
    vi.stubGlobal("fetch", fetchMock);

    await fetchRemoteSchema("http://localhost:3000");

    expect(fetchMock.mock.calls[0][1]).toEqual({ headers: undefined });
  });

  it("explains how to proceed when the server only returns the sign-in subset", async () => {
    vi.stubGlobal("fetch", respond({ partial: true, collections: [], globals: [] }));

    await expect(fetchRemoteSchema("http://localhost:3000")).rejects.toThrow(/--token/);
  });

  it("surfaces a failed request", async () => {
    vi.stubGlobal("fetch", respond({}, false));

    await expect(fetchRemoteSchema("http://localhost:3000", "bad")).rejects.toThrow(/Unauthorized/);
  });
});

describe("type-generator: flattenFields and generateTypes", () => {
  it("flattens row layout fields into top-level fields", () => {
    const fields = [
      { name: "id", type: "text" },
      {
        type: "row",
        fields: [
          { name: "firstName", type: "text", required: true },
          { name: "lastName", type: "text", required: true },
        ],
      },
      { name: "email", type: "email" },
    ];

    const flattened = flattenFields(fields);
    expect(flattened.map((f: any) => f.name)).toEqual([
      "id",
      "firstName",
      "lastName",
      "email",
    ]);
  });

  it("generates typescript interfaces with flattened row fields", () => {
    const schema = {
      collections: [
        {
          slug: "customers",
          fields: [
            {
              type: "row",
              fields: [
                { name: "firstName", type: "text", required: true },
                { name: "lastName", type: "text" },
              ],
            },
            { name: "company", type: "text" },
          ],
        },
      ],
      globals: [],
    };

    const code = generateTypes(schema);

    expect(code).toContain("export interface Customers {");
    expect(code).toContain("firstName: string;");
    expect(code).toContain("lastName?: string;");
    expect(code).toContain("company?: string;");
  });

  it("collects component keys from fields, slots, forms, layouts, and pages", () => {
    const schema = {
      admin: {
        components: {
          beforeDashboard: ["analytics-summary"],
          afterDashboard: "feed-stream",
        },
        pages: [
          { slug: "scanner", component: "door-scanner" },
          { slug: "door-checkin", component: "door-checkin" },
        ],
      },
      collections: [
        {
          slug: "check_ins",
          admin: {
            components: {
              beforeList: ["checkin-banner"],
              collectionView: {
                beforeViewHeader: ["qr-button"],
              },
            },
          },
          views: [
            { slug: "chart", components: { afterViewContent: ["chart-legend"] } },
          ],
          detail: [
            {
              type: "tabs",
              tabs: [
                { type: "tab", label: "Pass", items: [{ type: "custom", name: "PassPreview" }] },
              ],
            },
          ],
          fields: [
            {
              name: "scanner",
              type: "text",
              admin: { component: "check_ins.checkInScanner" },
            },
          ],
        },
      ],
      globals: [],
    };

    const keys = collectComponentKeys(schema);

    expect(Array.from(keys.fields)).toEqual(["check_ins.checkInScanner"]);
    expect(Array.from(keys.dashboard)).toContain("analytics-summary");
    expect(Array.from(keys.dashboard)).toContain("feed-stream");
    expect(Array.from(keys.pages)).toContain("door-scanner");
    expect(Array.from(keys.pages)).toContain("door-checkin");
    expect(Array.from(keys.collectionList)).toContain("checkin-banner");
    expect(Array.from(keys.collectionView)).toContain("qr-button");
    expect(Array.from(keys.collectionView)).toContain("chart-legend");
    expect(Array.from(keys.customComponents)).toContain("PassPreview");

    const code = generateTypes(schema);

    expect(code).toContain("declare module \"@dyrected/sdk\" {");
    expect(code).toContain("interface Register {");
    expect(code).toContain("schema: DyrectedSchema;");
    expect(code).toContain("componentKeys: {");
    expect(code).toContain('fields: "check_ins.checkInScanner";');
    expect(code).toMatch(/collectionView: "(qr-button" \| "chart-legend|chart-legend" \| "qr-button)";/);
    expect(code).toContain("forms: string;");
    expect(code).toContain('customComponents: "PassPreview";');
  });

  describe("field shapes that match what the API returns", () => {
    const schema = {
      collections: [
        {
          slug: "authors",
          fields: [
            { name: "name", type: "text", required: true },
            { name: "posts", type: "join", collection: "posts", on: "author" },
          ],
        },
        {
          slug: "posts",
          fields: [
            { name: "body", type: "richText", required: true },
            { name: "author", type: "relationship", relationTo: "authors" },
            {
              name: "layout",
              type: "blocks",
              blocks: [
                {
                  slug: "hero",
                  variants: [{ slug: "centered" }, { slug: "split" }],
                  fields: [{ name: "title", type: "text" }],
                },
                { slug: "quote", fields: [{ name: "text", type: "text" }] },
              ],
            },
          ],
        },
      ],
      globals: [],
    };

    const code = generateTypes(schema as any);

    it("types richText as the HTML string it is stored as", () => {
      expect(code).toContain("body: string;");
      expect(code).not.toContain("body: Record<string, unknown>");
    });

    it("includes join fields as an optional page of related documents", () => {
      expect(code).toContain(
        "posts?: { docs: Array<Posts | string>; hasNextPage: boolean; totalDocs: number };",
      );
    });

    it("keeps a join optional even when the schema marks it required", () => {
      const out = generateTypes({
        collections: [
          { slug: "posts", fields: [] },
          { slug: "authors", fields: [{ name: "posts", type: "join", collection: "posts", on: "author", required: true }] },
        ],
        globals: [],
      } as any);
      expect(out).toContain("posts?: {");
    });

    it("types a block's variant as a union of its variant slugs, only where declared", () => {
      expect(code).toContain('variant?: "centered" | "split";');
      const quote = code.slice(code.indexOf('blockType: "quote"'));
      expect(quote.slice(0, quote.indexOf("}"))).not.toContain("variant");
    });
  });
});
