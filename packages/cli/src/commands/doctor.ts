import type { Command } from "commander";
import chalk from "chalk";
import fs from "fs-extra";
import path from "path";
import { createJiti } from "jiti";
import { applyPlugins, findDuplicateSettingProblems, findInviteFieldProblems, findOrphanedPluginData, type OrphanedPluginData, type PluginState } from "@dyrected/core";
import { resolveAppSrcDir } from "../utils/detect.js";
import { loadCommandEnv } from "../utils/env.js";

function resolveConfigPath(cwd: string, srcDir: string): string {
  const inSrc = path.join(srcDir, "dyrected.config.ts");
  if (fs.existsSync(path.join(cwd, inSrc))) return inSrc;
  return "./dyrected.config.ts";
}

/**
 * What each plugin is, what it says it reaches, and where it and the app set the same thing.
 * Clashes are settled by `precedence`, so they are information and do not fail `--ci`.
 */
export function describePlugins(config: { pluginState?: PluginState }): string[] {
  const state = config.pluginState;
  if (!state) return [];

  const lines = state.plugins.flatMap((plugin) => {
    const { egress, secrets } = plugin.permissions ?? {};
    const reaches = [
      egress?.length ? `network: ${egress.join(", ")}` : "",
      secrets?.length ? `secrets: ${secrets.join(", ")}` : "",
    ].filter(Boolean);
    return [
      chalk.green(`✓ [plugins] ${plugin.name} (precedence "${plugin.precedence}")`),
      ...(reaches.length ? [chalk.gray(`   → declares ${reaches.join("; ")}`)] : []),
    ];
  });
  return [...lines, ...state.diagnostics.map((issue) => chalk.blue(`ℹ [plugins] ${issue.message}`))];
}

/**
 * Data a removed plugin left behind. Removing a plugin never drops its tables, so the data is kept and
 * comes back if the plugin is added again. Deleting it is a separate, deliberate step.
 */
export function describeOrphanedData(orphans: OrphanedPluginData[]): string[] {
  return orphans.map((orphan) =>
    chalk.blue(
      `ℹ [plugins] Orphaned plugin data: "${orphan.collection}" (${orphan.rows} ${orphan.rows === 1 ? "row" : "rows"}) from the removed plugin "${orphan.plugin}". ` +
        `It is kept, and comes back if you add the plugin again.`,
    ),
  );
}

/**
 * Checks the endpoints in a config for the mistakes that cost the most: a caller nobody vouches for, a
 * handler that writes but cannot tell a repeat delivery from a new one, and a handler that skips access rules.
 * Returns the lines to print and whether any of them is a warning.
 */
export function describeEndpoints(config: {
  endpoints?: Array<{ name: string; verify: unknown; idempotencyKey?: unknown; handler: unknown }>;
}): { lines: string[]; warnings: boolean } {
  const endpoints = config.endpoints ?? [];
  const lines: string[] = [];
  let warnings = false;
  const warn = (message: string) => {
    warnings = true;
    lines.push(chalk.yellow(`⚠️  [endpoints] ${message}`));
  };

  const seen = new Set<string>();
  for (const endpoint of endpoints) {
    const url = `/api/webhooks/${endpoint.name}`;
    if (seen.has(endpoint.name)) warn(`Two endpoints are named "${endpoint.name}", so only one answers ${url}. Rename one.`);
    seen.add(endpoint.name);

    if (endpoint.verify === "none") {
      warn(`${url} has verify: "none", so anyone who finds the URL can call it. Use a signature or shared secret if the caller can send one.`);
    }
    // A handler's source is the only place to look without running it, so these are hints, not proof.
    const source = typeof endpoint.handler === "function" ? Function.prototype.toString.call(endpoint.handler) : "";
    if (!endpoint.idempotencyKey && /\.(create|update|delete)\s*\(/.test(source)) {
      warn(`${url} writes content but sets no idempotencyKey. Providers send some events twice, so the write may happen twice.`);
    }
    if (/overrideAccess\s*:\s*true/.test(source)) {
      warn(`${url} uses overrideAccess: true, which skips your access rules. Give the endpoint's service actor access instead, unless the handler really needs to skip them.`);
    }
  }
  if (endpoints.length > 0 && !warnings) {
    lines.unshift(chalk.green(`✓ [endpoints] ${endpoints.length} ${endpoints.length === 1 ? "endpoint" : "endpoints"} checked.`));
  }
  return { lines, warnings };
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
    .addHelpText(
      "after",
      `
Examples:
  # Run health and configuration checks
  $ npx dyrected doctor

  # Run in CI mode (fails on warnings/errors)
  $ npx dyrected doctor --ci

  # Check with a specific env file
  $ npx dyrected doctor --env-path .env.production
`,
    )
    .action(async (options) => {
      const cwd = process.cwd();
      await loadCommandEnv({ cwd, envPath: options.envPath });

      console.log(chalk.bold("\n🩺 Dyrected Doctor Diagnostics\n"));

      let hasWarnings = false;
      let hasErrors = false;

      const srcDir = resolveAppSrcDir(cwd);
      const configRelative = options.config || resolveConfigPath(cwd, srcDir);
      const configPath = path.resolve(cwd, configRelative);

      if (!fs.existsSync(configPath)) {
        console.log(chalk.red(`✖ [config] Could not find configuration file at "${configRelative}".`));
        hasErrors = true;
        if (options.ci) process.exit(1);
        return;
      }

      console.log(chalk.green(`✓ [config] Found config at ${configRelative}`));

      let config: any = null;
      try {
        const jiti = createJiti(configPath);
        const mod = (await jiti.import(configPath)) as any;
        config = applyPlugins(mod.default || mod);
      } catch (err: any) {
        console.log(chalk.red(`✖ [config] Failed to load configuration: ${err.message}`));
        hasErrors = true;
        if (options.ci) process.exit(1);
        return;
      }

      for (const line of describePlugins(config)) console.log(line);
      const endpointReport = describeEndpoints(config);
      for (const line of endpointReport.lines) console.log(line);
      if (endpointReport.warnings) hasWarnings = true;
      for (const problem of findInviteFieldProblems(config.collections ?? [], config.admin?.multiTenant)) {
        console.log(chalk.red(`✖ [auth] ${problem}`));
        hasErrors = true;
      }
      for (const problem of findDuplicateSettingProblems(config.collections ?? [])) {
        console.log(chalk.yellow(`⚠ [duplicate] ${problem}`));
        hasWarnings = true;
      }
      if (config.db) {
        try {
          for (const line of describeOrphanedData(await findOrphanedPluginData(config))) console.log(line);
        } catch {
          // The database is not reachable from here; the other checks say so.
        }
      }

      // Check 1: Trash & Retention
      const trashConfig = config.trash;
      const isTrashEnabled = trashConfig?.enabled !== false;
      if (isTrashEnabled) {
        const retentionDays = trashConfig?.retentionDays !== undefined ? trashConfig.retentionDays : 30;
        const purgeCron = trashConfig?.purge?.cron ?? "0 3 * * *";

        if (retentionDays === null) {
          console.log(chalk.blue(`ℹ [trash] Trash is enabled with indefinite retention (items will not be auto-purged).`));
        } else {
          console.log(chalk.green(`✓ [trash] Trash & retention active (${retentionDays} days default retention, purge cron: "${purgeCron}").`));

          // Check if DB is available to inspect purge task execution
          if (config.db) {
            try {
              const lockRecord = await config.db.findOne({
                collection: "__task_locks",
                id: "dyrected:trash-purge",
              });

              if (lockRecord && lockRecord.lastFinishedAt) {
                const lastFinished = new Date(lockRecord.lastFinishedAt).getTime();
                const now = Date.now();
                // If more than 48 hours have passed without a run, warn
                if (now - lastFinished > 48 * 60 * 60 * 1000) {
                  console.log(
                    chalk.yellow(
                      `⚠️  [trash] 'dyrected:trash-purge' task has not run in over 48 hours (last finished: ${new Date(lastFinished).toLocaleString()}).\n` +
                      `   → Verify that your cron runner (e.g. createTaskRunner(config).runDue()) is active.`
                    )
                  );
                  hasWarnings = true;
                } else {
                  console.log(chalk.green(`✓ [trash] Purge runner is active (last completed: ${new Date(lastFinished).toLocaleString()}).`));
                }
              } else {
                console.log(
                  chalk.yellow(
                    `⚠️  [trash] No recorded runs found for 'dyrected:trash-purge' in __task_locks.\n` +
                    `   → If this is a new setup, run the task runner or invoke createTaskRunner(config).runDue() periodically.`
                  )
                );
                hasWarnings = true;
              }
            } catch {
              // Non-blocking if table not yet created
            }
          }
        }
      } else {
        console.log(chalk.blue(`ℹ [trash] Trash is disabled. Deletions are permanent immediately.`));
      }

      // Check 2: Auth Secret
      const jwtSecret = process.env.DYRECTED_JWT_SECRET;
      if (!jwtSecret || jwtSecret === "dyrected-default-secret-change-me" || jwtSecret.length < 16) {
        console.log(
          chalk.yellow(
            `⚠️  [auth] DYRECTED_JWT_SECRET is unset or using a default short value.\n` +
            `   → Set a strong, random 32+ character string in your environment variables for production security.`
          )
        );
        hasWarnings = true;
      } else {
        console.log(chalk.green(`✓ [auth] DYRECTED_JWT_SECRET configured securely.`));
      }

      // Check 3: Upload collections & Storage
      const collections = config.collections || [];
      const hasUploadCollections = collections.some((c: any) => c.upload === true);
      if (hasUploadCollections && !config.storage) {
        console.log(
          chalk.yellow(
            `⚠️  [storage] Collections with upload: true are configured, but no storage adapter (e.g. S3, Cloudinary) was found in config.storage.\n` +
            `   → In-memory/local storage will be used, which is ephemeral on serverless environments.`
          )
        );
        hasWarnings = true;
      } else if (hasUploadCollections) {
        console.log(chalk.green(`✓ [storage] Storage adapter configured for upload-enabled collections.`));
      }

      // Summary
      console.log("");
      if (!hasErrors && !hasWarnings) {
        console.log(chalk.green.bold("✨ All doctor diagnostics passed! System is healthy.\n"));
      } else if (hasErrors) {
        console.log(chalk.red.bold("✖ Diagnostics found errors that require attention.\n"));
        if (options.ci) process.exit(1);
      } else {
        console.log(chalk.yellow.bold("⚠️  Diagnostics found warnings to review.\n"));
        if (options.ci) process.exit(1);
      }
    });
}
