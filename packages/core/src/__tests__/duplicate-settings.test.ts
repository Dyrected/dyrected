import { describe, expect, it } from "vitest";
import { findDuplicateSettingProblems } from "../utils/duplicate-settings.js";

describe("findDuplicateSettingProblems", () => {
  it("reports settings that can't work, and nested ones that are ignored", () => {
    const fields = [
      { name: "title", type: "text", admin: { onDuplicate: "auto" } },
      { type: "row", fields: [{ name: "when", type: "date", admin: { onDuplicate: "ask" } }] },
      { name: "seo", type: "object", fields: [{ name: "slug", type: "text", admin: { onDuplicate: "clear" } }] },
    ];

    const problems = findDuplicateSettingProblems([{ slug: "pages", fields } as any]);

    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('pages.when: admin.onDuplicate is "ask" on a date field');
    expect(problems[1]).toContain("pages.seo.slug");
  });
});
