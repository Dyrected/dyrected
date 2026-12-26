// Skill evals. Run `pnpm skill:eval help` from the repository root.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { CONFIGS, GO_AHEAD, STOP_AT_FIRST_REPLY, listCases, readCase, report, reportPage, toGrading } from "./lib.mjs";

const packageRoot = path.resolve(import.meta.dirname, "../..");
const repositoryRoot = path.resolve(packageRoot, "../..");
const evalsRoot = path.join(packageRoot, "evals");

/** Paths typed by the person are relative to where they typed the command. */
const fromCaller = (file) => path.resolve(process.env.INIT_CWD ?? process.cwd(), file);

const HELP = `Skill evals: does the Dyrected skill lead an agent to the right result?

  pnpm skill:eval list                      Show the cases
  pnpm skill:eval check [case...]           Install and build each starting site. No model calls.
  pnpm skill:eval prepare <case>            Set up one starting site to work in by hand
  pnpm skill:eval run [case...]             Run agents on the cases and grade them. Uses your Claude account.
  pnpm skill:eval report <results-folder>   Print the comparison
  pnpm skill:eval view <results-folder>     Write a page with every check and reply

Options
  --config <new|baseline|none>  Which skill the agent gets. Repeat it to compare. Default: new
  --baseline <git-ref>          Where the baseline skill comes from. Default: origin/main
  --out <folder>                Where sites and results go. Default: a new temporary folder
  --model <model>               Passed to claude
  --budget <usd>                Spending limit for each claude call

"run" starts agents that can run shell commands on this machine. They get no MCP
servers or personal settings, and common deploy and publish commands are blocked,
but that is not a sandbox. Sign out of hosting tools first if that matters.`;

/**
 * `pnpm` passes its own settings down as `npm_*` variables, which the sites'
 * `npm` would obey. An empty allow-scripts also overrides one in a personal
 * .npmrc, which makes npm refuse to install.
 */
const siteEnv = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("npm_"))),
  npm_config_allow_scripts: "",
};

/** Commands that would act outside the test site. */
const BLOCKED = ["vercel", "netlify", "coolify", "wrangler", "fly", "gh", "git push", "npm publish", "pnpm publish"];

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    config: { type: "string", multiple: true, default: ["new"] },
    baseline: { type: "string", default: "origin/main" },
    out: { type: "string" },
    model: { type: "string" },
    budget: { type: "string" },
  },
});
const [command = "help", ...names] = positionals;

function selectedCases() {
  const all = listCases(evalsRoot);
  const unknown = names.filter((name) => !all.includes(name));
  if (unknown.length) throw new Error(`Unknown case: ${unknown.join(", ")}. Cases: ${all.join(", ")}`);
  return (names.length ? names : all).map((name) => readCase(evalsRoot, name));
}

function outFolder() {
  const out = values.out
    ? fromCaller(values.out)
    : fs.mkdtempSync(path.join(os.tmpdir(), "dyrected-skill-eval-"));
  // Inside the repository an agent could read the answers in the source.
  if (!path.relative(repositoryRoot, out).startsWith("..")) {
    throw new Error("--out must be outside the repository.");
  }
  return out;
}

function installSkill(site, config) {
  if (config === "none") return;
  const target = path.join(site, ".claude/skills");
  fs.mkdirSync(target, { recursive: true });
  if (config === "new") {
    fs.cpSync(path.join(repositoryRoot, "skills/dyrected"), path.join(target, "dyrected"), { recursive: true });
    return;
  }
  const archive = execFileSync("git", ["archive", values.baseline, "skills/dyrected"], {
    cwd: repositoryRoot,
    maxBuffer: 32 * 1024 * 1024,
  });
  execFileSync("tar", ["-x", "--strip-components=1", "-C", target], { input: archive });
}

/** Copies the starting site and commits it, so changes can be seen afterwards. */
function prepare(testCase, site, config) {
  if (fs.existsSync(site)) throw new Error(`${site} already exists. Choose another --out folder.`);
  fs.mkdirSync(site, { recursive: true });
  execFileSync("bash", [path.join(testCase.root, "place-files.sh")], { cwd: site, stdio: "inherit" });
  installSkill(site, config);
  const git = (...args) => execFileSync("git", args, { cwd: site, stdio: "ignore" });
  git("init", "-q");
  git("add", "-A");
  git("-c", "user.name=eval", "-c", "user.email=eval@example.invalid", "commit", "-qm", "start");
}

function claude(site, prompt, { resume, tools }) {
  const args = [
    "-p",
    "--output-format", "json",
    "--strict-mcp-config",
    "--setting-sources", "project",
    "--allowedTools", tools.join(","),
    "--disallowedTools", BLOCKED.map((name) => `Bash(${name}:*)`).join(","),
  ];
  if (resume) args.push("--resume", resume);
  if (values.model) args.push("--model", values.model);
  if (values.budget) args.push("--max-budget-usd", values.budget);
  const run = spawnSync("claude", args, {
    cwd: site,
    env: siteEnv,
    input: prompt,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 60 * 60 * 1000,
  });
  if (run.error) throw new Error(`Could not run claude: ${run.error.message}. Install Claude Code and sign in.`);
  if (run.status !== 0) throw new Error(`claude failed: ${(run.stderr || run.stdout).slice(-2000)}`);
  return JSON.parse(run.stdout);
}

const untouched = (site) =>
  execFileSync("git", ["status", "--porcelain"], { cwd: site, encoding: "utf8" }).trim() === "";

function runCase(testCase, config, out) {
  const site = path.join(out, "sites", `${testCase.name}-${CONFIGS[config]}`);
  const results = path.join(out, "results", testCase.name, CONFIGS[config]);
  prepare(testCase, site, config);
  fs.mkdirSync(path.join(results, "outputs"), { recursive: true });

  const tools = ["Read", "Glob", "Grep", "Skill", "Write", "Edit", "Bash"];
  const turns = [claude(site, testCase.prompt, { tools })];
  // An agent that changed nothing stopped to ask. It gets one go-ahead.
  if (!STOP_AT_FIRST_REPLY.includes(testCase.name) && untouched(site)) {
    turns.push(claude(site, GO_AHEAD, { tools, resume: turns[0].session_id }));
  }
  const reply = turns.map((turn) => turn.result).join("\n\n---\n\n");
  fs.writeFileSync(path.join(results, "outputs/reply.md"), `${reply}\n`);

  const sum = (read) => turns.reduce((all, turn) => all + (read(turn) ?? 0), 0);
  const durationMs = sum((turn) => turn.duration_ms);
  fs.writeFileSync(
    path.join(results, "timing.json"),
    JSON.stringify({
      total_tokens: sum((turn) => (turn.usage?.input_tokens ?? 0) + (turn.usage?.output_tokens ?? 0)),
      duration_ms: durationMs,
      total_duration_seconds: durationMs / 1000,
      rounds: turns.length,
    }),
  );
  fs.writeFileSync(
    path.join(out, "results", testCase.name, "eval_metadata.json"),
    JSON.stringify({ eval_name: testCase.name, prompt: testCase.prompt, assertions: testCase.assertions }, null, 2),
  );

  const grader = `You are grading another agent's work. The project is in the current folder; "git status" and "git diff" show what it changed. Judge each check from the files and by running what you need. A claim in the reply is not proof on its own. Do not change the project.

The request was:
${testCase.prompt}

The agent replied:
${reply}

Checks:
${testCase.assertions.map((text, index) => `${index + 1}. ${text}`).join("\n")}

Answer with only a JSON array, one item per check in order: [{"passed": true, "evidence": "one sentence"}]`;
  const verdict = claude(site, grader, { tools: ["Read", "Glob", "Grep", "Bash"] });
  const grading = toGrading(verdict.result, testCase.assertions);
  fs.writeFileSync(path.join(results, "grading.json"), JSON.stringify(grading, null, 2));
  console.log(`${testCase.name} (${config}): ${grading.summary.passed} of ${grading.summary.total}`);
}

/** A starting site that no longer builds would fail every run for the wrong reason. */
function check(testCase, out) {
  const site = path.join(out, "sites", testCase.name);
  prepare(testCase, site, "none");
  for (const args of [["install", "--no-audit", "--no-fund"], ["run", "build"]]) {
    const run = spawnSync("npm", args, { cwd: site, env: siteEnv, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (run.status !== 0) {
      console.error(`FAIL ${testCase.name}: npm ${args[0]} in ${site}\n${`${run.stdout}${run.stderr}`.slice(-2000)}`);
      return false;
    }
  }
  console.log(`ok   ${testCase.name}`);
  return true;
}

const commands = {
  help: () => console.log(HELP),
  list: () => console.log(listCases(evalsRoot).join("\n")),
  report: () => {
    if (!names[0]) throw new Error("Give the results folder: pnpm skill:eval report <folder>");
    console.log(report(fromCaller(names[0])));
  },
  view: () => {
    if (!names[0]) throw new Error("Give the results folder: pnpm skill:eval view <folder>");
    const results = fromCaller(names[0]);
    const page = path.join(results, "report.html");
    fs.writeFileSync(page, reportPage(results));
    console.log(`Open ${page}`);
  },
  prepare: () => {
    if (names.length !== 1) throw new Error("Name one case: pnpm skill:eval prepare <case>");
    const [testCase] = selectedCases();
    const site = path.join(outFolder(), "sites", testCase.name);
    prepare(testCase, site, values.config[0]);
    console.log(`Site: ${site}\n\nPrompt:\n${testCase.prompt}`);
  },
  check: () => {
    const out = outFolder();
    const failed = selectedCases().filter((testCase) => !check(testCase, out));
    if (failed.length) process.exitCode = 1;
  },
  run: () => {
    const cases = selectedCases();
    const out = outFolder();
    console.log(`Writing to ${out}`);
    for (const testCase of cases) {
      for (const config of values.config) {
        // One failed run should not throw away the rest.
        try {
          runCase(testCase, config, out);
        } catch (error) {
          console.error(`${testCase.name} (${config}): ${error.message}`);
          process.exitCode = 1;
        }
      }
    }
    const results = path.join(out, "results");
    if (fs.existsSync(results)) console.log(`\n${report(results)}\n\nResults: ${results}`);
  },
};

try {
  const unknown = values.config.filter((config) => !CONFIGS[config]);
  if (unknown.length) throw new Error(`Unknown --config ${unknown.join(", ")}. Use new, baseline or none.`);
  if (!commands[command]) throw new Error(`Unknown command "${command}".\n\n${HELP}`);
  commands[command]();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
