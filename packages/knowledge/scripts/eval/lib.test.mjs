import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { listCases, readCase, report, reportPage, toGrading } from "./lib.mjs";

const evalsRoot = path.resolve(import.meta.dirname, "../../evals");

describe("skill eval cases", () => {
  it("each has a prompt, checks and a starting site that exists", () => {
    const names = listCases(evalsRoot);
    expect(names).toContain("deploy");
    for (const name of names) {
      const testCase = readCase(evalsRoot, name);
      expect(testCase.prompt, name).not.toContain("---");
      expect(testCase.assertions.length, name).toBeGreaterThan(0);
      const script = fs.readFileSync(path.join(testCase.root, "place-files.sh"), "utf8");
      const fixture = script.match(/fixtures\/([\w-]+)/)?.[1];
      expect(fs.existsSync(path.join(evalsRoot, "fixtures", fixture ?? "missing")), name).toBe(true);
    }
  });
});

describe("toGrading", () => {
  it("reads the array out of a reply and counts only real passes", () => {
    const grading = toGrading('Here:\n```json\n[{"passed":true},{"passed":"yes","evidence":"e"}]\n```', ["a", "b"]);
    expect(grading.summary).toEqual({ passed: 1, failed: 1, total: 2, pass_rate: 0.5 });
    expect(grading.expectations[1]).toEqual({ text: "b", passed: false, evidence: "e" });
  });

  it.each(["no json here", '[{"passed":true}]'])("refuses an incomplete verdict: %s", (reply) => {
    expect(() => toGrading(reply, ["a", "b"])).toThrow("Run the case again");
  });
});

describe("report", () => {
  it("compares configurations and marks what was not run", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "dyrected-report-"));
    const write = (name, config, passed, total) => {
      fs.mkdirSync(path.join(root, name, config), { recursive: true });
      fs.writeFileSync(path.join(root, name, config, "grading.json"), JSON.stringify({ summary: { passed, total } }));
    };
    write("a", "with_skill", 2, 2);
    write("a", "old_skill", 1, 2);
    write("b", "with_skill", 3, 4);
    expect(report(root)).toBe(
      [
        "| Case | with_skill | old_skill |",
        "| --- | --- | --- |",
        "| a | 2 of 2 | 1 of 2 |",
        "| b | 3 of 4 | not run |",
        "| Total | 5 of 6 | 1 of 2 |",
      ].join("\n"),
    );
    fs.rmSync(root, { recursive: true, force: true });
  });
});

describe("reportPage", () => {
  it("shows checks and replies as text, never as markup", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "dyrected-page-"));
    const run = path.join(root, "a", "with_skill");
    fs.mkdirSync(path.join(run, "outputs"), { recursive: true });
    fs.writeFileSync(path.join(run, "outputs/reply.md"), "<script>alert(1)</script>");
    fs.writeFileSync(
      path.join(run, "grading.json"),
      JSON.stringify({
        summary: { passed: 0, total: 1 },
        expectations: [{ text: "Uses <img>", passed: false, evidence: 'said "no"' }],
      }),
    );
    const page = reportPage(root);
    expect(page).not.toContain("<script>");
    expect(page).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(page).toContain("Uses &lt;img&gt;");
    expect(page).toContain("said &quot;no&quot;");
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("says which folder to give when there is nothing to show", () => {
    expect(() => reportPage(path.join(os.tmpdir(), "dyrected-missing"))).toThrow("does not exist");
  });
});
