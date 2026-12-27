import { describe, expect, it } from "vitest";
import { setupEnv, setupSteps } from "../utils/setup-steps.js";

describe("setupSteps", () => {
  it("is the same four steps on every path", () => {
    for (const backend of ["cloud", "self-hosted"] as const) {
      for (const path of ["agent", "manual"] as const) {
        expect(setupSteps({ backend, path }).map((step) => step.id)).toEqual(["install", "model", "check", "handoff"]);
      }
    }
  });

  it("gives an agent a task of under ten lines", () => {
    expect(setupSteps({ backend: "cloud" })[1]!.code!.split("\n").length).toBeLessThan(10);
  });

  it("names the framework for init, and nothing it does not know", () => {
    expect(setupSteps({ backend: "self-hosted", framework: "nextjs" })[0]!.code).toBe("npx dyrected init --backend self-hosted --framework next");
    expect(setupSteps({ backend: "self-hosted", framework: "lovable" })[0]!.code).toBe("npx dyrected init --backend self-hosted");
  });
});

describe("setupEnv", () => {
  it("uses the API address and adds the browser names for the framework", () => {
    expect(setupEnv({ framework: "nuxt", projectId: "p1", apiKey: "pk", apiUrl: "https://cloud.example.com/projects/p1" })).toBe(
      [
        "DYRECTED_URL=https://cloud.example.com",
        "DYRECTED_PROJECT_ID=p1",
        "DYRECTED_API_KEY=pk",
        "NUXT_PUBLIC_DYRECTED_URL=https://cloud.example.com",
        "NUXT_PUBLIC_DYRECTED_PROJECT_ID=p1",
        "NUXT_PUBLIC_DYRECTED_API_KEY=pk",
      ].join("\n"),
    );
  });

  it("gives nothing when a value is missing", () => {
    expect(setupEnv({ projectId: "p1", apiUrl: "https://x.test" })).toBeNull();
  });
});
