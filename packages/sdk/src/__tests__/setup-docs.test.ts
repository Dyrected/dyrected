import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { setupSteps } from "../utils/setup-steps.js";

/** The docs page is written by hand, so this is what keeps it saying the same thing as the setup page. */
const page = readFileSync(
  new URL("../../../../apps/docs/content/docs/guides/ai-and-coding-agents/set-up-in-four-steps.mdx", import.meta.url),
  "utf8",
);

describe("the four steps in the docs", () => {
  it("uses the same titles and code", () => {
    for (const path of ["agent", "manual"] as const) {
      for (const step of setupSteps({ backend: "cloud", path, framework: "next" })) {
        expect(page).toContain(step.title);
        for (const line of step.code?.split("\n") ?? []) expect(page).toContain(line.trim());
      }
    }
  });
});
