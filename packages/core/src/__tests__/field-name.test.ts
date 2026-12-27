import { describe, expect, it } from "vitest";
import { assertFieldName } from "../utils/field-name.js";
import { parseMongoWhere, parseSqlWhere } from "../utils/parse-where.js";

describe("field names that reach a database query", () => {
  it("accepts the names a collection can have", () => {
    for (const name of ["title", "_status", "meta.title", "old-slug", "full name", "título", "og:image", "a/b", "tags[0]", "price$"]) {
      expect(assertFieldName(name)).toBe(name);
    }
  });

  it.each(["a'b", 'a"b', "a`b", "a\\b", "a?b", "a,b", "a{b", "a\nb", "$where", "$$ROOT", ""])("refuses %j with a 400", (name) => {
    expect(() => assertFieldName(name)).toThrow(expect.objectContaining({ statusCode: 400 }));
  });

  it("checks every filter field before a SQL adapter sees it, at any depth", () => {
    const column = (field: string) => `json_extract(data, '$.${field}')`;
    const where = { or: [{ title: "a" }, { and: [{ "x') OR 1=1 --": { equals: 1 } }] }] };
    expect(() => parseSqlWhere(where, column)).toThrow("is not a field name");
  });

  it("does not let a filter field name a MongoDB operator", () => {
    expect(() => parseMongoWhere({ $expr: { equals: { $eq: ["$a", "$b"] } } })).toThrow("is not a field name");
  });
});
