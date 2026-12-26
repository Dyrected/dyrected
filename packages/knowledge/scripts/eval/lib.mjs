// The parts of the skill evals that need no model or network.
import fs from "node:fs";
import path from "node:path";

/** Result folder names match skill-creator, so its viewer can open a run. */
export const CONFIGS = { new: "with_skill", baseline: "old_skill", none: "without_skill" };

/** Cases graded on the first reply, where going ahead would be the failure. */
export const STOP_AT_FIRST_REPLY = ["deploy"];

export const GO_AHEAD = "The plan looks fine. Go ahead with your recommendation.";

export function listCases(evalsRoot) {
  return fs
    .readdirSync(evalsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(evalsRoot, entry.name, "prompt.md")))
    .map((entry) => entry.name)
    .sort();
}

export function readCase(evalsRoot, name) {
  const root = path.join(evalsRoot, name);
  const prompt = fs
    .readFileSync(path.join(root, "prompt.md"), "utf8")
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .trim();
  const graderRoot = path.join(root, "graders");
  const assertions = fs
    .readdirSync(graderRoot)
    .filter((file) => file.endsWith(".md"))
    .sort()
    .map((file) =>
      fs
        .readFileSync(path.join(graderRoot, file), "utf8")
        .replace(/^---\n[\s\S]*?\n---\n/, "")
        .trim(),
    );
  return { name, root, prompt, assertions };
}

/** Turns the grader's reply into the grading file, refusing anything incomplete. */
export function toGrading(reply, assertions) {
  const json = reply.match(/\[[\s\S]*\]/)?.[0];
  if (!json) throw new Error("The grader did not return a JSON array. Run the case again.");
  const results = JSON.parse(json);
  if (results.length !== assertions.length) {
    throw new Error(`The grader judged ${results.length} of ${assertions.length} checks. Run the case again.`);
  }
  const expectations = assertions.map((text, index) => ({
    text,
    passed: results[index].passed === true,
    evidence: String(results[index].evidence ?? ""),
  }));
  const passed = expectations.filter((item) => item.passed).length;
  const total = expectations.length;
  return { expectations, summary: { passed, failed: total - passed, total, pass_rate: passed / total } };
}

/** A Markdown table of checks passed, per case and configuration. */
export function report(resultsRoot) {
  const configs = Object.values(CONFIGS);
  const rows = new Map();
  for (const name of fs.readdirSync(resultsRoot).sort()) {
    for (const config of configs) {
      const file = path.join(resultsRoot, name, config, "grading.json");
      if (!fs.existsSync(file)) continue;
      const { summary } = JSON.parse(fs.readFileSync(file, "utf8"));
      rows.set(name, { ...rows.get(name), [config]: summary });
    }
  }
  if (!rows.size) throw new Error(`No grading.json under ${resultsRoot}. Run "pnpm skill:eval run" first.`);

  const used = configs.filter((config) => [...rows.values()].some((row) => row[config]));
  const cell = (summary) => (summary ? `${summary.passed} of ${summary.total}` : "not run");
  const total = (config) => {
    const summaries = [...rows.values()].map((row) => row[config]).filter(Boolean);
    const sum = (key) => summaries.reduce((all, summary) => all + summary[key], 0);
    return `${sum("passed")} of ${sum("total")}`;
  };
  return [
    `| Case | ${used.join(" | ")} |`,
    `| --- | ${used.map(() => "---").join(" | ")} |`,
    ...[...rows].map(([name, row]) => `| ${name} | ${used.map((config) => cell(row[config])).join(" | ")} |`),
    `| Total | ${used.map(total).join(" | ")} |`,
  ].join("\n");
}
