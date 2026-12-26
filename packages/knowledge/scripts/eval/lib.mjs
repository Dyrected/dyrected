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

const readIfThere = (file, read) => (fs.existsSync(file) ? read(fs.readFileSync(file, "utf8")) : undefined);

/** Every graded run under a results folder, in the order cases and configurations are listed. */
export function readResults(resultsRoot) {
  if (!fs.existsSync(resultsRoot)) throw new Error(`${resultsRoot} does not exist. Give the folder "run" printed.`);
  const cases = [];
  for (const name of fs.readdirSync(resultsRoot).sort()) {
    const runs = {};
    for (const config of Object.values(CONFIGS)) {
      const folder = path.join(resultsRoot, name, config);
      const grading = readIfThere(path.join(folder, "grading.json"), JSON.parse);
      if (!grading) continue;
      runs[config] = {
        grading,
        reply: readIfThere(path.join(folder, "outputs/reply.md"), String),
        timing: readIfThere(path.join(folder, "timing.json"), JSON.parse),
      };
    }
    if (!Object.keys(runs).length) continue;
    const metadata = readIfThere(path.join(resultsRoot, name, "eval_metadata.json"), JSON.parse);
    cases.push({ name, prompt: metadata?.prompt, runs });
  }
  if (!cases.length) throw new Error(`No grading.json under ${resultsRoot}. Run "pnpm skill:eval run" first.`);
  return cases;
}

/** Checks passed per case and configuration, plus totals. */
function summarise(cases) {
  const configs = Object.values(CONFIGS).filter((config) => cases.some((item) => item.runs[config]));
  const cell = (summary) => (summary ? `${summary.passed} of ${summary.total}` : "not run");
  const total = (config) => {
    const summaries = cases.map((item) => item.runs[config]?.grading.summary).filter(Boolean);
    const sum = (key) => summaries.reduce((all, summary) => all + summary[key], 0);
    return `${sum("passed")} of ${sum("total")}`;
  };
  const rows = cases.map((item) => [item.name, ...configs.map((config) => cell(item.runs[config]?.grading.summary))]);
  return { configs, rows: [...rows, ["Total", ...configs.map(total)]] };
}

/** A Markdown table of checks passed, per case and configuration. */
export function report(resultsRoot) {
  const { configs, rows } = summarise(readResults(resultsRoot));
  const line = (cells) => `| ${cells.join(" | ")} |`;
  return [line(["Case", ...configs]), line(["---", ...configs.map(() => "---")]), ...rows.map(line)].join("\n");
}

// Replies and evidence are written by agents, so all of it is shown as text.
const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

/** One self-contained page: the comparison, then every check and reply. */
export function reportPage(resultsRoot) {
  const cases = readResults(resultsRoot);
  const { configs, rows } = summarise(cases);
  const labels = { with_skill: "New skill", old_skill: "Baseline skill", without_skill: "No skill" };
  const row = (cells, tag) => `<tr>${cells.map((cell) => `<${tag}>${escapeHtml(cell)}</${tag}>`).join("")}</tr>`;

  const run = (config, { grading, reply, timing }) => {
    const { passed, total } = grading.summary;
    const minutes = timing?.duration_ms ? `, ${Math.round(timing.duration_ms / 60000)} min` : "";
    const checks = grading.expectations
      .map(
        (check) =>
          `<li class="${check.passed ? "pass" : "fail"}"><strong>${check.passed ? "Passed" : "Failed"}</strong> ${escapeHtml(check.text)}<p>${escapeHtml(check.evidence)}</p></li>`,
      )
      .join("");
    const answer = reply ? `<details><summary>Agent's reply</summary><pre>${escapeHtml(reply)}</pre></details>` : "";
    return `<h3>${labels[config]}: ${passed} of ${total}${minutes}</h3><ul>${checks}</ul>${answer}`;
  };

  const sections = cases.map(
    (item) =>
      `<details class="case"><summary>${escapeHtml(item.name)}</summary>` +
      (item.prompt ? `<blockquote>${escapeHtml(item.prompt)}</blockquote>` : "") +
      configs.filter((config) => item.runs[config]).map((config) => run(config, item.runs[config])).join("") +
      `</details>`,
  );

  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Skill eval results</title>
<style>
  :root { color-scheme: light dark; --pass: #1a7f37; --fail: #c62828; --line: #8884; }
  @media (prefers-color-scheme: dark) { :root { --pass: #5fd17a; --fail: #ff7b72; } }
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 52rem; margin: 2rem auto; padding: 0 1rem; }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border-bottom: 1px solid var(--line); padding: .4rem .6rem; text-align: left; }
  tr:last-child td { font-weight: 600; }
  .case { border-top: 1px solid var(--line); padding: .75rem 0; }
  summary { cursor: pointer; }
  .case > summary { font-weight: 600; }
  ul { padding-left: 0; list-style: none; }
  li { margin-bottom: .75rem; }
  li p { margin: .1rem 0 0; opacity: .75; }
  .pass strong { color: var(--pass); }
  .fail strong { color: var(--fail); }
  pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: .85rem; border: 1px solid var(--line); padding: 1rem; }
  blockquote { margin: .5rem 0; padding-left: 1rem; border-left: 3px solid var(--line); }
</style>
<h1>Skill eval results</h1>
<p>One run can be luck. Read the evidence before acting on a small difference.</p>
<div class="scroll"><table><thead>${row(["Case", ...configs.map((config) => labels[config])], "th")}</thead><tbody>${rows.map((cells) => row(cells, "td")).join("")}</tbody></table></div>
<h2>Cases</h2>
${sections.join("\n")}
</html>
`;
}
