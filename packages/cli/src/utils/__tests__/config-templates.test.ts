import { describe, expect, it } from "vitest";
import { buildEnvTemplate, buildViteEnvTemplate } from "../config-templates.js";

describe("config-templates", () => {
  it("emits DYRECTED_PROJECT_ID and NEXT_PUBLIC_DYRECTED_PROJECT_ID for cloud Next.js", () => {
    const env = buildEnvTemplate("next", "cloud", "sqlite", "local");

    expect(env).toContain("Dyrected Cloud project");
    expect(env).toContain("DYRECTED_PROJECT_ID=");
    expect(env).toContain("NEXT_PUBLIC_DYRECTED_PROJECT_ID=");
    expect(env).not.toContain("SITE_ID");
  });

  it("emits DYRECTED_PROJECT_ID and NUXT_PUBLIC_DYRECTED_PROJECT_ID for cloud Nuxt", () => {
    const env = buildEnvTemplate("nuxt", "cloud", "sqlite", "local");

    expect(env).toContain("Dyrected Cloud project");
    expect(env).toContain("DYRECTED_PROJECT_ID=");
    expect(env).toContain("NUXT_PUBLIC_DYRECTED_PROJECT_ID=");
    expect(env).not.toContain("SITE_ID");
  });

  it("emits self-hosted runtime variables without SITE_ID", () => {
    const env = buildEnvTemplate("next", "self-hosted", "postgres", "local");

    expect(env).toContain("DATABASE_URL=");
    expect(env).toContain("DYRECTED_JWT_SECRET=");
    expect(env).toContain("NEXT_PUBLIC_DYRECTED_URL=http://localhost:3000/dyrected");
    expect(env).not.toContain("SITE_ID");
  });

  it("emits DYRECTED_PROJECT_ID and VITE_DYRECTED_PROJECT_ID for Vite SPAs", () => {
    const env = buildViteEnvTemplate();

    expect(env).toContain("Dyrected Cloud project");
    expect(env).toContain("DYRECTED_PROJECT_ID=");
    expect(env).toContain("VITE_DYRECTED_PROJECT_ID=");
    expect(env).not.toContain("SITE_ID");
  });
});
