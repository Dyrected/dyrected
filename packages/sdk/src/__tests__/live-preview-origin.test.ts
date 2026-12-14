import { describe, expect, it } from "vitest";
import { resolveLivePreviewOrigin } from "../live-preview-origin.js";

describe("resolveLivePreviewOrigin", () => {
  it("keeps the open behavior only when '*' is passed explicitly", () => {
    expect(resolveLivePreviewOrigin("*")).toEqual({ origin: "*", parentOnly: false });
  });

  it("reduces a full admin URL to its origin so it matches event.origin", () => {
    expect(resolveLivePreviewOrigin("https://admin.example.com/admin?x=1")).toEqual({
      origin: "https://admin.example.com",
      parentOnly: false,
    });
  });

  it("prefers an explicit serverURL over what the browser reports", () => {
    expect(
      resolveLivePreviewOrigin("https://admin.example.com", {
        ancestorOrigins: ["https://evil.example"],
        referrer: "https://evil.example/page",
      }).origin,
    ).toBe("https://admin.example.com");
  });

  it("trusts the framing window's origin when no serverURL is given", () => {
    expect(resolveLivePreviewOrigin(undefined, { ancestorOrigins: ["https://admin.example.com"] })).toEqual({
      origin: "https://admin.example.com",
      parentOnly: false,
    });
  });

  it("falls back to the referrer where ancestorOrigins is unavailable (Firefox)", () => {
    expect(resolveLivePreviewOrigin(undefined, { referrer: "https://admin.example.com/admin/posts/1" })).toEqual({
      origin: "https://admin.example.com",
      parentOnly: false,
    });
  });

  it("only trusts the direct parent when nothing can be derived", () => {
    expect(resolveLivePreviewOrigin(undefined, {})).toEqual({ origin: "*", parentOnly: true });
    expect(resolveLivePreviewOrigin(undefined, { referrer: "" })).toEqual({ origin: "*", parentOnly: true });
  });

  it("ignores an unparsable serverURL instead of trusting it", () => {
    expect(resolveLivePreviewOrigin("not a url", {})).toEqual({ origin: "*", parentOnly: true });
  });
});
