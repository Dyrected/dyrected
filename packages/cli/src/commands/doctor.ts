import type { Command } from "commander";
import chalk from "chalk";
import fs from "fs-extra";
import path from "path";
import { createJiti } from "jiti";
import { applyPlugins, findDuplicateSettingProblems, findInviteFieldProblems, findOrphanedPluginData, type OrphanedPluginData, type PluginState } from "@dyrected/core";
import { resolveAppSrcDir } from "../utils/detect.js";
import { loadCommandEnv } from "../utils/env.js";
import { checkAdminAuth, checkEmail, checkEnvFiles, checkLocalSecrets, checkModel, checkNavigation, checkSite, isCloudProject } from "../doctor/local-checks.js";
import { checkMcp } from "../doctor/mcp-checks.js";
import { checkCloud, checkServerNavigation } from "../doctor/remote-checks.js";
import { buildReport, type DoctorFinding, type DoctorReport, type DoctorSkipped } from "../doctor/report.js";

function resolveConfigPath(cwd: string, srcDir: string): string {
  const inSrc = path.join(srcDir, "dyrected.config.ts");
  if (fs.existsSync(path.join(cwd, inSrc))) return inSrc;
  return "./dyrected.config.ts";
}

/**
 * What each plugin is, what it says it reaches, and where it and the app set the same thing.
 * Clashes are settled by `precedence`, so they are information and do not fail `--ci`.
 */
export function describePlugins(config: { pluginState?: PluginState }): DoctorFinding[] {
  const state = config.pluginState;
  if (!state) return [];

  const plugins = state.plugins.map((plugin): DoctorFinding => {
    const { egress, secrets } = plugin.permissions ?? {};
    const reaches = [
      egress?.length ? `network: ${egress.join(", ")}` : "",
      secrets?.length ? `secrets: ${secrets.join(", ")}` : "",
    ].filter(Boolean);
    const declares = reaches.length ? `, declares ${reaches.join("; ")}` : "";
    return { id: "plugins.loaded", level: "pass", area: "plugins", message: `${plugin.name} (precedence "${plugin.precedence}")${declares}` };
  });
  return [
    ...plugins,
    ...state.diagnostics.map((issue): DoctorFinding => ({ id: "plugins.diagnostic", level: "info", area: "plugins", message: issue.message })),
  ];
}

/**
 * Data a removed plugin left behind. Removing a plugin never drops its tables, so the data is kept and
 * comes back if the plugin is added again. Deleting it is a separate, deliberate step.
 */
export function describeOrphanedData(orphans: OrphanedPluginData[]): DoctorFinding[] {
  return orphans.map((orphan) => ({
    id: "plugins.orphaned-data",
    level: "info",
    area: "plugins",
    message:
      `Orphaned plugin data: "${orphan.collection}" (${orphan.rows} ${orphan.rows === 1 ? "row" : "rows"}) from the removed plugin "${orphan.plugin}". ` +
      `It is kept, and comes back if you add the plugin again.`,
  }));
}

/**
 * Checks the endpoints in a config for the mistakes that cost the most: a caller nobody vouches for, a
 * handler that writes but cannot tell a repeat delivery from a new one, and a handler that skips access rules.
 */
export function describeEndpoints(config: {
  endpoints?: Array<{ name: string; verify: unknown; idempotencyKey?: unknown; handler: unknown }>;
}): DoctorFinding[] {
  const endpoints = config.endpoints ?? [];
  const findings: DoctorFinding[] = [];
  const warn = (id: string, message: string, fix: string) => findings.push({ id, level: "warning", area: "endpoints", message, fix });

  const seen = new Set<string>();
  for (const endpoint of endpoints) {
    const url = `/api/webhooks/${endpoint.name}`;
    if (seen.has(endpoint.name)) {
      warn("endpoints.duplicate-name", `Two endpoints are named "${endpoint.name}", so only one answers ${url}.`, "Rename one.");
    }
    seen.add(endpoint.name);

    if (endpoint.verify === "none") {
      warn(
        "endpoints.unverified",
        `${url} has verify: "none", so anyone who finds the URL can call it.`,
        "Use a signature or shared secret if the caller can send one.",
      );
    }
    // A handler's source is the only place to look without running it, so these are hints, not proof.
    const source = typeof endpoint.handler === "function" ? Function.prototype.toString.call(endpoint.handler) : "";
    if (!endpoint.idempotencyKey && /\.(create|update|delete)\s*\(/.test(source)) {
      warn(
        "endpoints.no-idempotency-key",
        `${url} writes content but sets no idempotencyKey. Providers send some events twice, so the write may happen twice.`,
        "Set idempotencyKey to the event's id.",
      );
    }
    if (/overrideAccess\s*:\s*true/.test(source)) {
      warn(
        "endpoints.override-access",
        `${url} uses overrideAccess: true, which skips your access rules.`,
        "Give the endpoint's service actor access instead, unless the handler really needs to skip them.",
      );
    }
  }
  if (endpoints.length > 0 && findings.length === 0) {
    const noun = endpoints.length === 1 ? "endpoint" : "endpoints";
    findings.push({ id: "endpoints.checked", level: "pass", area: "endpoints", message: `${endpoints.length} ${noun} checked.` });
  }
  return findings;
}

/** Fields whose `allowNewOptions` can't offer what was added before, because they sit inside another field. */
function findNestedNewOptions(fields: any[], path: string, nested = false): string[] {
  return (fields ?? []).flatMap((field) => {
    const here = field.name ? `${path}.${field.name}` : path;
    const own = nested && field.admin?.allowNewOptions ? [here] : [];
    const inside = [...(field.fields ?? []), ...(field.blocks ?? []).flatMap((block: any) => block.fields ?? [])];
    return [...own, ...findNestedNewOptions(inside, here, nested || field.type !== "row")];
  });
}

/** Field settings that are wrong or won't do what they say. */
export function describeFieldSettings(config: any): DoctorFinding[] {
  const collections = config.collections ?? [];
  return [
    ...findInviteFieldProblems(collections, config.admin?.multiTenant).map(
      (message): DoctorFinding => ({ id: "auth.invite-fields", level: "error", area: "auth", message }),
    ),
    ...collections
      .flatMap((collection: any) => findNestedNewOptions(collection.fields, collection.slug))
      .map(
        (path: string): DoctorFinding => ({
          id: "fields.new-options-nested",
          level: "warning",
          area: "fields",
          message: `\`${path}\` sets allowNewOptions inside another field, so values added before are not offered again.`,
          fix: "Move the field to the top level of the collection, or use a collection for these choices.",
        }),
      ),
    ...findDuplicateSettingProblems(collections).map(
      (message): DoctorFinding => ({ id: "fields.on-duplicate", level: "warning", area: "fields", message }),
    ),
  ];
}

async function checkTrash(config: any): Promise<DoctorFinding[]> {
  const trash = config.trash;
  const one = (level: DoctorFinding["level"], id: string, message: string, fix?: string): DoctorFinding[] => [
    { id, level, area: "trash", message, fix },
  ];
  if (trash?.enabled === false) return one("info", "trash.disabled", "Trash is disabled. Deletions are permanent immediately.");

  const retentionDays = trash?.retentionDays !== undefined ? trash.retentionDays : 30;
  const purgeCron = trash?.purge?.cron ?? "0 3 * * *";
  if (retentionDays === null) {
    return one("info", "trash.indefinite", "Trash is enabled with indefinite retention (items will not be auto-purged).");
  }
  const findings = one("pass", "trash.active", `Trash & retention active (${retentionDays} days default retention, purge cron: "${purgeCron}").`);
  if (!config.db) return findings;
  const runTasks = "Run your task runner, or call createTaskRunner(config).runDue() on a schedule.";
  try {
    const lock = await config.db.findOne({ collection: "__task_locks", id: "dyrected:trash-purge" });
    if (!lock?.lastFinishedAt) {
      return [...findings, ...one("warning", "trash.never-purged", "No recorded runs of the 'dyrected:trash-purge' task.", runTasks)];
    }
    const last = new Date(lock.lastFinishedAt);
    const stale = Date.now() - last.getTime() > 48 * 60 * 60 * 1000;
    return [
      ...findings,
      ...(stale
        ? one("warning", "trash.purge-stopped", `'dyrected:trash-purge' has not run in over 48 hours (last finished: ${last.toLocaleString()}).`, runTasks)
        : one("pass", "trash.purging", `Purge runner is active (last completed: ${last.toLocaleString()}).`)),
    ];
  } catch {
    // The table does not exist until the app has run once.
    return findings;
  }
}

function checkAuthSecret(secret = process.env.DYRECTED_JWT_SECRET): DoctorFinding {
  return !secret || secret === "dyrected-default-secret-change-me" || secret.length < 16
    ? {
        id: "auth.jwt-secret",
        level: "warning",
        area: "auth",
        message: "DYRECTED_JWT_SECRET is unset or using a default short value.",
        fix: "Set DYRECTED_JWT_SECRET to a random value of 32 characters or more: openssl rand -hex 32",
      }
    : { id: "auth.jwt-secret", level: "pass", area: "auth", message: "DYRECTED_JWT_SECRET configured securely." };
}

function checkStorage(config: any): DoctorFinding[] {
  if (!(config.collections || []).some((collection: any) => collection.upload)) return [];
  return [
    config.storage
      ? { id: "storage.adapter", level: "pass", area: "storage", message: "Storage adapter configured for upload-enabled collections." }
      : {
          id: "storage.missing",
          level: "warning",
          area: "storage",
          message: "You have upload collections but no `storage` adapter, so files are lost on serverless hosts.",
          fix: "Set `storage` in dyrected.config.ts, for example S3, Cloudinary or local disk.",
        },
  ];
}

export interface DoctorOptions {
  config?: string;
  envPath?: string;
  components?: string;
  url?: string;
}

/** A secret that Cloud holds but this machine lacks only matters when running locally, so it does not fail `--ci`. */
function settleSecrets(findings: DoctorFinding[]): DoctorFinding[] {
  const onCloud = findings.filter((finding) => finding.id === "secrets.cloud").map((finding) => finding.message.split(" ")[0]);
  return findings.map((finding) =>
    finding.id === "secrets.local-missing" && onCloud.includes(finding.message.split(" ")[0])
      ? { ...finding, level: "info", message: `${finding.message} It is set on Cloud.` }
      : finding,
  );
}

/** Runs every check and returns what it found, printing nothing itself. */
export async function runDoctor(options: DoctorOptions, cwd = process.cwd()): Promise<DoctorReport> {
  await loadCommandEnv({ cwd, envPath: options.envPath });

  const configRelative = options.config || resolveConfigPath(cwd, resolveAppSrcDir(cwd));
  const configPath = path.resolve(cwd, configRelative);
  const failed = (id: string, message: string, fix: string) => buildReport([{ id, level: "error", area: "config", message, fix }]);
  if (!fs.existsSync(configPath)) {
    return failed("config.not-found", `Could not find a config at "${configRelative}".`, "Pass its path with --config.");
  }

  let config: any;
  try {
    const jiti = createJiti(configPath);
    const mod = (await jiti.import(configPath)) as any;
    config = applyPlugins(mod.default || mod);
  } catch (error: any) {
    return failed("config.invalid", `Failed to load ${configRelative}: ${error.message}`, `Fix the error in ${configRelative}.`);
  }

  const findings: DoctorFinding[] = [{ id: "config.found", level: "pass", area: "config", message: `Found config at ${configRelative}` }];
  const skipped: DoctorSkipped[] = [];
  findings.push(...describePlugins(config), ...describeEndpoints(config), ...describeFieldSettings(config));
  if (config.db) {
    try {
      findings.push(...describeOrphanedData(await findOrphanedPluginData(config)));
    } catch (error: any) {
      skipped.push({ id: "plugins.orphaned-data", reason: `The database could not be read: ${error.message}` });
    }
  }
  // One check that throws, such as a secrets vault that cannot be reached, must not lose the rest of the report.
  const run = async (id: string, check: () => DoctorFinding[] | Promise<DoctorFinding[]>) => {
    try {
      findings.push(...(await check()));
    } catch (error: any) {
      skipped.push({ id, reason: error.message });
    }
  };
  await run("trash", () => checkTrash(config));
  // Cloud signs sign-in tokens itself, so a Cloud project has no use for this secret.
  await run("auth", () => (isCloudProject(config) ? [] : [checkAuthSecret()]));
  // Cloud supplies storage, and leaves the setting out of the bundle.
  await run("storage", () => (isCloudProject(config) ? [] : checkStorage(config)));
  await run("secrets", () => checkLocalSecrets(config));
  await run("secrets", () => checkEnvFiles(cwd));
  await run("email", () => checkEmail(config));
  await run("navigation", () => checkNavigation(config));
  await run("auth", () => checkAdminAuth(config));
  await run("site", () => checkSite(config));
  await run("model", () => checkModel(config));
  await run("mcp", () => checkMcp(config, cwd));

  const remote = { cwd, configPath, components: options.components, url: options.url, envPath: options.envPath };
  for (const result of [await checkCloud(config, remote), await checkServerNavigation(config, remote)]) {
    findings.push(...result.findings);
    skipped.push(...result.skipped);
  }
  return buildReport(settleSecrets(findings), skipped);
}

const MARKS = {
  pass: chalk.green("✓"),
  info: chalk.blue("ℹ"),
  advice: chalk.cyan("◇"),
  warning: chalk.yellow("⚠️ "),
  error: chalk.red("✖"),
} as const;

export function formatReport(report: DoctorReport): string {
  const lines = report.findings.flatMap((finding) => [
    `${MARKS[finding.level]} [${finding.area}] ${finding.message}`,
    ...(finding.fix && finding.level !== "pass" ? [chalk.gray(`   → ${finding.fix}`)] : []),
  ]);
  lines.push(...report.skipped.map((check) => chalk.gray(`- Not checked (${check.id}): ${check.reason}`)));

  const { error, warning, advice } = report.counts;
  const summary = error
    ? chalk.red.bold("✖ Diagnostics found errors that require attention.")
    : warning
      ? chalk.yellow.bold("⚠️  Diagnostics found warnings to review.")
      : chalk.green.bold("✨ All doctor diagnostics passed! System is healthy.");
  const tips = advice ? chalk.cyan(`${advice} suggestion${advice === 1 ? "" : "s"} about your content model. These do not fail --ci.`) : "";
  return [...lines, "", summary, ...(tips ? [tips] : [])].join("\n");
}

/** Config files and drivers may log while loading; `--json` must leave stdout holding only the report. */
async function withStdoutOnStderr<T>(work: () => Promise<T>): Promise<T> {
  const write = process.stdout.write;
  process.stdout.write = process.stderr.write.bind(process.stderr) as typeof process.stdout.write;
  try {
    return await work();
  } finally {
    process.stdout.write = write;
  }
}

export function registerDoctor(program: Command) {
  program
    .command("doctor")
    .description("Check health and diagnostics of your Dyrected configuration and environment")
    .option(
      "-c, --config <path>",
      "Path to your dyrected.config.ts",
    )
    .option(
      "--env-path <path>",
      "Path to an env file to load before inspecting",
    )
    .option(
      "--ci",
      "Exit with a non-zero code if any warnings or errors are found",
    )
    .option("--json", "Print the results as JSON")
    .option("--components <path>", "The admin component entry you deploy with, for the deployed-version check")
    .option("-u, --url <url>", "Server or Cloud API URL (defaults to $DYRECTED_URL)")
    .addHelpText(
      "after",
      `
Examples:
  # Run health and configuration checks
  $ npx dyrected doctor

  # Run in CI mode (fails on warnings/errors)
  $ npx dyrected doctor --ci

  # Machine-readable results, for scripts and coding agents
  $ npx dyrected doctor --json

  # Check with a specific env file
  $ npx dyrected doctor --env-path .env.production
`,
    )
    .action(async (options) => {
      if (options.json) {
        const report = await withStdoutOnStderr(() => runDoctor(options));
        process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
        // A database pool can keep the process alive, and a script is waiting for it to end.
        process.stdout.write("", () => process.exit(options.ci && !report.ok ? 1 : 0));
        return;
      }
      console.log(chalk.bold("\n🩺 Dyrected Doctor Diagnostics\n"));
      const report = await runDoctor(options);
      console.log(`${formatReport(report)}\n`);
      // A database pool can keep the process alive, so end it once the report is written.
      process.stdout.write("", () => process.exit(options.ci && !report.ok ? 1 : 0));
    });
}
