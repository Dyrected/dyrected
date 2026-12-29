import { describe, expect, it } from "vitest";
import { collectPreviewUrlValidationIssues } from "../utils/declarative-hooks";

describe("global previewUrl validation", () => {
  it("allows plain relative path literals on globals", () => {
    const issues = collectPreviewUrlValidationIssues({
      collections: [],
      globals: [
        { slug: "site-navigation", fields: [{ name: "docsBaseUrl", type: "url" }], admin: { previewUrl: "/" } },
        { slug: "store-info", fields: [], admin: { previewUrl: "/contact" } },
      ],
    });
    expect(issues).toEqual([]);
  });

  it("validates Jexl previewUrl expressions on globals with global surface", () => {
    const ok = collectPreviewUrlValidationIssues({
      collections: [],
      globals: [
        { slug: "site-navigation", fields: [{ name: "locale", type: "text" }], admin: { previewUrl: "siteUrl + '/' + locale" } },
      ],
    });
    expect(ok).toEqual([]);

    const bad = collectPreviewUrlValidationIssues({
      collections: [],
      globals: [
        { slug: "site-navigation", fields: [], admin: { previewUrl: "siteUrl + '/' + unknownField" } },
      ],
    });
    expect(bad).toHaveLength(1);
    expect(bad[0]).toMatchObject({
      surface: "global.admin.previewUrl",
      path: 'globals["site-navigation"].admin.previewUrl',
    });
  });
});
