import { describe, expect, it } from "vitest";
import { linkAttributes } from "../utils/link.js";

describe("linkAttributes", () => {
  it("reads both shapes a url field can hold", () => {
    expect(linkAttributes("/about")).toEqual({ href: "/about", label: "/about" });
    expect(linkAttributes({ url: "https://example.com", label: "Order", newTab: true, noFollow: true })).toEqual({
      href: "https://example.com",
      label: "Order",
      target: "_blank",
      rel: "noopener noreferrer nofollow",
    });
  });

  it("gives nothing without a safe address", () => {
    for (const value of [null, "", { label: "x" }, "javascript:alert(1)", " JAVA\tscript:alert(1)", "data:text/html,x"]) {
      expect(linkAttributes(value)).toBeNull();
    }
  });
});
