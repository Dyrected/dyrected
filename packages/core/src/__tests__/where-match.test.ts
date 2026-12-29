import { describe, expect, it } from "vitest";
import { matchesWhere } from "../utils/where-match.js";

const doc = { id: "d1", tenantId: "acme", status: "draft", budget: 300, tags: null, owner: { id: "u1" } };

describe("matchesWhere", () => {
  it("matches everything when there is no clause", () => {
    expect(matchesWhere(doc, undefined)).toBe(true);
    expect(matchesWhere(doc, {})).toBe(true);
  });

  it("never matches a missing document", () => {
    expect(matchesWhere(null, { tenantId: { equals: "acme" } })).toBe(false);
  });

  it("compares with equals, including the scalar shorthand", () => {
    expect(matchesWhere(doc, { tenantId: { equals: "acme" } })).toBe(true);
    expect(matchesWhere(doc, { tenantId: { equals: "globex" } })).toBe(false);
    expect(matchesWhere(doc, { tenantId: "acme" })).toBe(true);
  });

  it("is strict about types, so a number is not its string", () => {
    expect(matchesWhere(doc, { budget: { equals: "300" } })).toBe(false);
    expect(matchesWhere(doc, { budget: { equals: 300 } })).toBe(true);
  });

  it("handles not_equals and its aliases, with a scalar, a list or a nested operator", () => {
    expect(matchesWhere(doc, { tenantId: { not_equals: "globex" } })).toBe(true);
    expect(matchesWhere(doc, { tenantId: { ne: "acme" } })).toBe(false);
    expect(matchesWhere(doc, { tenantId: { not_equals: ["globex", "initech"] } })).toBe(true);
    expect(matchesWhere(doc, { tenantId: { not: { in: ["acme"] } } })).toBe(false);
  });

  it("handles in and not_in", () => {
    expect(matchesWhere(doc, { tenantId: { in: ["acme", "globex"] } })).toBe(true);
    expect(matchesWhere(doc, { tenantId: { in: ["globex"] } })).toBe(false);
    expect(matchesWhere(doc, { tenantId: { not_in: ["globex"] } })).toBe(true);
    expect(matchesWhere(doc, { tenantId: { in: "acme" as never } })).toBe(false);
  });

  it("matches list fields item-by-item for in, not_in, and not_equals arrays", () => {
    const tagged = { id: "d2", tags: ["new", "popular"], extras: ["b1", "b2"] };
    const renewal = { id: "d3", tags: ["renewal"], extras: [] as string[] };
    const empty = { id: "d4", tags: null };

    expect(matchesWhere(tagged, { tags: { in: ["new"] } })).toBe(true);
    expect(matchesWhere(renewal, { tags: { in: ["new"] } })).toBe(false);
    expect(matchesWhere(empty, { tags: { in: ["new"] } })).toBe(false);

    expect(matchesWhere(tagged, { tags: { not_in: ["new"] } })).toBe(false);
    expect(matchesWhere(renewal, { tags: { not_in: ["new"] } })).toBe(true);
    expect(matchesWhere(empty, { tags: { not_in: ["new"] } })).toBe(true);

    expect(matchesWhere(tagged, { extras: { not_equals: ["b2"] } })).toBe(false);
    expect(matchesWhere(renewal, { extras: { not_equals: ["b2"] } })).toBe(true);
    expect(matchesWhere(tagged, { extras: { in: ["b2"] } })).toBe(true);
    expect(matchesWhere(renewal, { extras: { in: ["b2"] } })).toBe(false);
  });

  it("orders numbers and strings, but not mixed types", () => {
    expect(matchesWhere(doc, { budget: { gt: 200 } })).toBe(true);
    expect(matchesWhere(doc, { budget: { gte: 300 } })).toBe(true);
    expect(matchesWhere(doc, { budget: { lt: 300 } })).toBe(false);
    expect(matchesWhere(doc, { budget: { lte: 300 } })).toBe(true);
    expect(matchesWhere(doc, { budget: { gt: "200" } })).toBe(false);
    expect(matchesWhere(doc, { missing: { gt: 1 } })).toBe(false);
  });

  it("handles exists, treating null and undefined as absent", () => {
    expect(matchesWhere(doc, { tenantId: { exists: true } })).toBe(true);
    expect(matchesWhere(doc, { tags: { exists: true } })).toBe(false);
    expect(matchesWhere(doc, { tags: { exists: false } })).toBe(true);
    expect(matchesWhere(doc, { missing: { exists: false } })).toBe(true);
  });

  it("combines clauses with AND, OR and NOT, in any case", () => {
    expect(matchesWhere(doc, { AND: [{ tenantId: "acme" }, { status: "draft" }] })).toBe(true);
    expect(matchesWhere(doc, { and: [{ tenantId: "acme" }, { status: "live" }] })).toBe(false);
    expect(matchesWhere(doc, { OR: [{ tenantId: "globex" }, { status: "draft" }] })).toBe(true);
    expect(matchesWhere(doc, { OR: [{ tenantId: "globex" }, { status: "live" }] })).toBe(false);
    expect(matchesWhere(doc, { NOT: [{ tenantId: "globex" }] })).toBe(true);
    expect(matchesWhere(doc, { NOT: { tenantId: "acme" } })).toBe(false);
    expect(matchesWhere(doc, { tenantId: "acme", status: "live" })).toBe(false);
  });

  it("reads nested fields by dotted path", () => {
    expect(matchesWhere(doc, { "owner.id": { equals: "u1" } })).toBe(true);
    expect(matchesWhere(doc, { "owner.id": { equals: "u2" } })).toBe(false);
  });

  it("refuses what it cannot decide exactly instead of guessing", () => {
    expect(matchesWhere(doc, { tenantId: { contains: "ac" } })).toBe(false);
    expect(matchesWhere(doc, { tenantId: { not_contains: "zz" } })).toBe(false);
    expect(matchesWhere(doc, { tenantId: { like: "ac%" } })).toBe(false);
    expect(matchesWhere(doc, { tenantId: { starts_with: "ac" } })).toBe(false);
    expect(matchesWhere(doc, { tenantId: { somethingElse: "acme" } } as never)).toBe(false);
    expect(matchesWhere(doc, { OR: "nope" } as never)).toBe(false);
  });
});
