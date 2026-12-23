import { afterEach, describe, expect, it, vi } from "vitest";
import { previewBuild, skipPreviewBuild } from "../deploy.js";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("preview builds", () => {
  it("recognises Vercel and Netlify environments that are not production", () => {
    expect(previewBuild({ VERCEL_ENV: "preview" })).toBe("Vercel preview");
    expect(previewBuild({ NETLIFY: "true", CONTEXT: "deploy-preview" })).toBe("Netlify deploy-preview");
    expect(previewBuild({ VERCEL_ENV: "production" })).toBeNull();
    expect(previewBuild({ NETLIFY: "true", CONTEXT: "production" })).toBeNull();
    expect(previewBuild({})).toBeNull();
  });

  it("is skipped only by a build hook, so deploying by hand still works", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(skipPreviewBuild({ skipOnError: true })).toBe(true);
    expect(skipPreviewBuild({})).toBe(false);
  });
});
