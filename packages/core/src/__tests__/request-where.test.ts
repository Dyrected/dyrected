import { describe, expect, it } from "vitest";
import {
  InvalidWhereError,
  parseRequestWhere,
} from "../utils/request-where.js";

const url = (qs: string) => `http://localhost/api/collections/pages?${qs}`;

describe("parseRequestWhere", () => {
  it("returns undefined when the request has no where", () => {
    expect(parseRequestWhere(url("limit=5"))).toBeUndefined();
    expect(parseRequestWhere(url("where="))).toBeUndefined();
  });

  it("reads the JSON form", () => {
    const qs = `where=${encodeURIComponent(JSON.stringify({ slug: { equals: "home" } }))}`;
    expect(parseRequestWhere(url(qs))).toEqual({ slug: { equals: "home" } });
  });

  it("reads a double-encoded JSON value", () => {
    const json = encodeURIComponent(JSON.stringify({ slug: { equals: "a b" } }));
    expect(parseRequestWhere(url(`where=${encodeURIComponent(json)}`))).toEqual({
      slug: { equals: "a b" },
    });
  });

  it("reads the bracket form", () => {
    expect(parseRequestWhere(url("where[slug][equals]=home"))).toEqual({
      slug: { equals: "home" },
    });
    expect(
      parseRequestWhere(url("where%5Bslug%5D%5Bequals%5D=home")),
    ).toEqual({ slug: { equals: "home" } });
  });

  it("combines several bracket conditions", () => {
    expect(
      parseRequestWhere(url("where[slug][equals]=home&where[title][contains]=Hi")),
    ).toEqual({ slug: { equals: "home" }, title: { contains: "Hi" } });
  });

  it("reads indexed and empty-bracket arrays", () => {
    expect(
      parseRequestWhere(
        url("where[or][0][slug][equals]=a&where[or][1][slug][equals]=b"),
      ),
    ).toEqual({ or: [{ slug: { equals: "a" } }, { slug: { equals: "b" } }] });

    expect(
      parseRequestWhere(url("where[status][in][]=draft&where[status][in][]=live")),
    ).toEqual({ status: { in: ["draft", "live"] } });
  });

  it("converts the literals operators need", () => {
    expect(parseRequestWhere(url("where[price][gt]=10"))).toEqual({
      price: { gt: 10 },
    });
    expect(parseRequestWhere(url("where[price][equals]=10"))).toEqual({
      price: { equals: "10" },
    });
    expect(parseRequestWhere(url("where[image][exists]=false"))).toEqual({
      image: { exists: false },
    });
    expect(parseRequestWhere(url("where[status][in]=a,b"))).toEqual({
      status: { in: ["a", "b"] },
    });
  });

  it.each([
    ["garbage JSON", "where=not-json"],
    ["JSON array", `where=${encodeURIComponent("[1,2]")}`],
    ["JSON scalar", "where=5"],
    ["mixed spellings", "where=%7B%7D&where[a][equals]=1"],
    ["repeated where", "where=%7B%7D&where=%7B%7D"],
    ["unbalanced bracket", "where[slug][equals=home"],
    ["bad exists", "where[a][exists]=maybe"],
    ["prototype key (bracket)", "where[__proto__][polluted]=1"],
    ["prototype key (json)", `where=${encodeURIComponent('{"__proto__":{"x":1}}')}`],
    ["too deep", "where" + "[a]".repeat(12) + "=1"],
  ])("rejects %s", (_name, qs) => {
    expect(() => parseRequestWhere(url(qs))).toThrow(InvalidWhereError);
  });

  it("does not pollute Object.prototype", () => {
    expect(() => parseRequestWhere(url("where[__proto__][polluted]=1"))).toThrow();
    expect(({} as any).polluted).toBeUndefined();
  });
});
