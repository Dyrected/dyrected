import { describe, expect, it } from "vitest";
import { interpolateUrlPattern } from "../utils/url-pattern.js";

describe("interpolateUrlPattern", () => {
  const doc = { slug: "hello", category: "news", id: 42, empty: null };

  it("fills {field}, the form the docs show", () => {
    expect(interpolateUrlPattern("/blog/{slug}", doc)).toBe("/blog/hello");
    expect(interpolateUrlPattern("/{category}/{slug}", doc)).toBe("/news/hello");
  });

  it("fills {{field}}, with or without spaces", () => {
    expect(interpolateUrlPattern("/blog/{{slug}}", doc)).toBe("/blog/hello");
    expect(interpolateUrlPattern("/blog/{{ slug }}", doc)).toBe("/blog/hello");
  });

  it("fills :field", () => {
    expect(interpolateUrlPattern("/blog/:slug", doc)).toBe("/blog/hello");
  });

  it("writes numbers as text and missing or null fields as nothing", () => {
    expect(interpolateUrlPattern("/items/{id}", doc)).toBe("/items/42");
    expect(interpolateUrlPattern("/x/{missing}/y", doc)).toBe("/x//y");
    expect(interpolateUrlPattern("/x/{empty}", doc)).toBe("/x/");
  });

  it("keeps a port number: a colon only starts a placeholder before a letter", () => {
    expect(interpolateUrlPattern("https://example.com:3000/{slug}", doc)).toBe("https://example.com:3000/hello");
  });

  it("returns a fixed path unchanged, and tolerates a missing document", () => {
    expect(interpolateUrlPattern("/about", doc)).toBe("/about");
    expect(interpolateUrlPattern("/{slug}", undefined)).toBe("/");
  });
});
