import { describe, expect, it } from "vitest";
import { SETUP_PROMPT_BUILDER, SETUP_PROMPT_CLOUD, SETUP_PROMPT_SELF_HOSTED } from "@dyrected/knowledge";
import { buildGuideUrl, buildPrompt } from "./utils";

describe("buildGuideUrl", () => {
  it("includes useful setup context without exposing credentials", () => {
    const url = new URL(
      buildGuideUrl({
        apiKey: "secret-api-key",
        baseUrl: "https://api.example.com/dyrected",
        defaultTechStack: "nextjs",
        projectId: "proj_123",
      }),
    );

    expect(url.origin + url.pathname).toBe("https://www.dyrected.com/guide");
    expect(url.searchParams.get("source")).toBe("admin");
    // The website guide does not read a framework, so none is sent.
    expect(url.searchParams.has("stack")).toBe(false);
    expect(url.searchParams.get("projectId")).toBe("proj_123");
    expect(url.searchParams.get("endpoint")).toBe(
      "https://api.example.com/dyrected",
    );
    expect(url.toString()).not.toContain("secret-api-key");
  });

  it("falls back to legacy siteId when projectId is omitted", () => {
    const url = new URL(
      buildGuideUrl({
        siteId: "site_123",
      }),
    );

    expect(url.searchParams.get("projectId")).toBe("site_123");
  });
});

describe("buildPrompt", () => {
  const connected = { apiKey: "secret-api-key", baseUrl: "https://api.example.com", projectId: "proj_123" };

  it("is a few lines that point at the full guide", () => {
    for (const prompt of [buildPrompt({}), buildPrompt(connected), buildPrompt({ isSelfHosted: true })]) {
      expect(prompt.split(/\s+/).length).toBeLessThan(150);
      expect(prompt).toContain("https://docs.dyrected.com/setup-guide-");
      expect(prompt).toContain("npx skills add dyrected/agent-skills@dyrected");
    }
  });

  it("adds Cloud credentials when it has all of them", () => {
    expect(buildPrompt({})).toBe(SETUP_PROMPT_CLOUD);
    const prompt = buildPrompt(connected);
    expect(prompt).toContain("- Project ID: proj_123");
    expect(prompt).toContain("- Project API key: secret-api-key");
    expect(prompt).toContain("- Base URL: https://api.example.com");
  });

  it("supports legacy siteId when adding Cloud credentials", () => {
    expect(buildPrompt({ ...connected, projectId: undefined, siteId: "site_1" })).toContain("- Project ID: site_1");
  });

  it("gives an app builder the prompt that needs no terminal", () => {
    expect(buildPrompt({}, "builder")).toBe(SETUP_PROMPT_BUILDER);
    const prompt = buildPrompt(connected, "builder");
    expect(prompt).not.toContain("npx skills add");
    expect(prompt).toContain("- Project ID: proj_123");
  });

  it("never gives a self-hosted project Cloud credentials", () => {
    const prompt = buildPrompt({ ...connected, isSelfHosted: true });
    expect(prompt).toBe(SETUP_PROMPT_SELF_HOSTED);
    expect(prompt).not.toContain("secret-api-key");
  });
});
