import type { Command } from "commander";
import chalk from "chalk";
import path from "path";
import { loadCommandEnv } from "../utils/env.js";
import { commandKeyFromEnv } from "../utils/cloud-client.js";
import { resolveAppSrcDir } from "../utils/detect.js";
import { runGenerateTypes } from "../utils/type-generator.js";
import { deployProject, reportDeployError, skipPreviewBuild } from "./deploy.js";

/**
 * `sync:schema` is deprecated: it delegates to `deploy`, so a project has one write path and a sync can no longer
 * overwrite what was deployed or the plugins installed from the dashboard. Its flags keep working, because existing
 * projects call it from their build.
 */
export function registerSyncSchema(program: Command) {
  program
    .command("sync:schema")
    .description("Deprecated: use `dyrected deploy`")
    .option("-k, --api-key <key>", "A project secret key (default: DYRECTED_SECRET_KEY)")
    .option("--project-id <id>", "Your Dyrected Project ID")
    .option("-s, --site-id <id>", "Alias for --project-id")
    .option("-u, --url <url>", "Cloud API URL (defaults to $DYRECTED_URL, then Dyrected Cloud)")
    .option("-c, --config <path>", "Path to your dyrected.config.ts")
    .option("--env-path <path>", "Path to an env file to load before deploying")
    .option("--skip-on-error", "For build hooks: warn instead of failing, and do nothing in Vercel or Netlify preview builds")
    .option("--skip-types", "Skip automatic type generation after a successful deploy")
    .action(async (options) => {
      console.warn(chalk.yellow("\n⚠  `sync:schema` is deprecated and now runs `dyrected deploy`. Update your scripts to call it directly.\n"));
      if (skipPreviewBuild(options)) return;
      try {
        await loadCommandEnv({ cwd: process.cwd(), envPath: options.envPath });
        const apiKey = options.apiKey || commandKeyFromEnv();
        const siteId =
          options.projectId || options.siteId || process.env.DYRECTED_PROJECT_ID || process.env.DYRECTED_SITE_ID;
        // Self-hosted and preview builds run this too, and have nothing to deploy to.
        if (!apiKey || !siteId) {
          console.warn(chalk.yellow("⚠  Skipping deploy: API Key or Project ID missing.\n"));
          return;
        }

        const { configPath } = await deployProject(options);

        if (!options.skipTypes) {
          console.log(chalk.blue("\nGenerating types..."));
          await runGenerateTypes({
            config: configPath,
            output: path.join(resolveAppSrcDir(process.cwd()), "dyrected-types.ts"),
          });
        }
      } catch (error: any) {
        if (options.skipOnError) {
          console.warn(chalk.yellow(`\n⚠  Deploy failed, but skipping error as requested: ${error.message}`));
          return;
        }
        reportDeployError(error);
        process.exit(1);
      }
    });
}
