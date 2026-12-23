import type { Command } from "commander";
import chalk from "chalk";
import fs from "fs-extra";
import path from "path";
import { buildBundle } from "../utils/bundle/build-bundle.js";
import { hasBlockingFindings } from "../utils/bundle/compat-check.js";
import { cloudRequest, CloudRequestError, resolveCloudTarget, type CloudTarget } from "../utils/cloud-client.js";
import { resolveAppSrcDir } from "../utils/detect.js";

function resolveConfigPath(cwd: string, srcDir: string): string {
  const inSrc = path.join(srcDir, "dyrected.config.ts");
  return fs.existsSync(path.join(cwd, inSrc)) ? inSrc : "./dyrected.config.ts";
}

/** Uploads a built bundle directory (see `dyrected bundle`) to a project. */
export async function uploadBundle(target: CloudTarget, directory: string, fetchImpl: typeof fetch = fetch) {
  const manifest = await fs.readJson(path.join(directory, "manifest.json"));
  const [schema, serverJs, sourceMap, componentsJs, componentsMap] = await Promise.all([
    fs.readJson(path.join(directory, "schema.json")),
    fs.readFile(path.join(directory, "server.js"), "utf8"),
    fs.readFile(path.join(directory, "server.js.map"), "utf8").catch(() => undefined),
    manifest.components ? fs.readFile(path.join(directory, "components.js"), "utf8") : undefined,
    manifest.components ? fs.readFile(path.join(directory, "components.js.map"), "utf8").catch(() => undefined) : undefined,
  ]);
  return cloudRequest<{ deployment: { id: string; version: string; functionCount: number } }>(
    target,
    "/deployments",
    { method: "POST", body: { manifest, schema, serverJs, sourceMap, componentsJs, componentsMap } },
    fetchImpl,
  );
}

/**
 * The name of the preview or development environment a host is building, if it is one. A Cloud project has one live
 * deployment, so a build hook must not replace it with a branch's code.
 */
export function previewBuild(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.VERCEL_ENV && env.VERCEL_ENV !== "production") return `Vercel ${env.VERCEL_ENV}`;
  if (env.NETLIFY === "true" && env.CONTEXT && env.CONTEXT !== "production") return `Netlify ${env.CONTEXT}`;
  return null;
}

/**
 * Whether a build hook (`--skip-on-error`) should leave the live project alone. Call before env files are loaded, so
 * only what the host itself set counts.
 */
export function skipPreviewBuild(options: { skipOnError?: boolean }): boolean {
  const preview = options.skipOnError ? previewBuild() : null;
  if (preview) console.log(chalk.gray(`Not deploying from a ${preview} build. Run \`dyrected deploy\` to deploy it anyway.`));
  return Boolean(preview);
}

export interface DeployOptions {
  apiKey?: string;
  projectId?: string;
  siteId?: string;
  url?: string;
  envPath?: string;
  /** Path to `dyrected.config.ts`. Defaults to the one in the app's source directory, then the project root. */
  config?: string;
  components?: string;
  /** Directory the bundle is built into. */
  out?: string;
}

/**
 * Bundles the config and makes it the project's live code and schema. The only way the CLI writes to a Cloud
 * project's schema: `dyrected deploy`, `dyrected nav push` and the deprecated `sync:schema` all go through here.
 * Prints compatibility findings and throws when the bundle cannot be deployed.
 */
export async function deployProject(options: DeployOptions, cwd = process.cwd()) {
  const target = await resolveCloudTarget(options, cwd);
  const configRelative = options.config || resolveConfigPath(cwd, resolveAppSrcDir(cwd));
  const configPath = path.resolve(cwd, configRelative);
  if (!fs.existsSync(configPath)) throw new Error(`Could not find a config at "${configRelative}". Pass one with --config.`);

  console.log(chalk.blue(`Building ${configRelative}...`));
  const { manifest, directory } = await buildBundle({
    configPath,
    outDir: path.resolve(cwd, options.out ?? ".dyrected/bundles"),
    componentsEntry: options.components,
  });

  for (const finding of manifest.compatibility.findings) {
    const mark = finding.severity === "error" ? chalk.red("✖") : chalk.yellow("⚠");
    console.log(`${mark} [${finding.code}] ${finding.message}${finding.file ? chalk.gray(`  (${finding.file})`) : ""}`);
    console.log(chalk.gray(`   → ${finding.suggestion}`));
  }
  if (hasBlockingFindings(manifest.compatibility.findings)) {
    throw new Error("Fix the problems above before deploying. Nothing was uploaded.");
  }

  console.log(chalk.blue(`Deploying ${manifest.version} to ${target.apiUrl}...`));
  const { deployment } = await uploadBundle(target, directory!);
  console.log(chalk.green(`✔  Deployed ${deployment.version} (${deployment.functionCount} function(s)) to project ${target.siteId}`));
  return { ...deployment, configPath: configRelative };
}

/** Prints why a deploy failed, including what Cloud said was missing. */
export function reportDeployError(error: any) {
  if (error instanceof CloudRequestError && error.body?.missing) {
    console.error(chalk.red(`\nCloud rejected the bundle: ${error.message}`));
    for (const id of error.body.missing) console.error(chalk.red(`   - missing ${id}`));
  } else {
    console.error(chalk.red(`\nError: ${error.message}`));
  }
}

export function registerDeploy(program: Command) {
  program
    .command("deploy")
    .description("Bundle your config and deploy it to your Dyrected Cloud project")
    .option("-k, --api-key <key>", "A project secret key (default: DYRECTED_SECRET_KEY)")
    .option("--project-id <id>", "Your Dyrected Project ID")
    .option("-s, --site-id <id>", "Alias for --project-id")
    .option("-u, --url <url>", "Cloud API URL (defaults to $DYRECTED_URL, then Dyrected Cloud)")
    .option("-c, --config <path>", "Path to your dyrected.config.ts")
    .option("--components <path>", "Entry file whose default export is your admin component registry")
    .option("-o, --out <dir>", "Directory to build the bundle into", ".dyrected/bundles")
    .option("--env-path <path>", "Path to an env file to load before deploying")
    .option("--skip-on-error", "For build hooks: warn instead of failing, and do nothing in Vercel or Netlify preview builds")
    .addHelpText(
      "after",
      `
Builds a bundle, checks it will run in Cloud, uploads it, and makes it live. Cloud loads it in the sandbox
before activating, so a bundle that cannot start is rejected and your current code keeps running.
Uploading identical code again just makes it live again, which is how you roll back (or use the dashboard).

Examples:
  # Deploy using DYRECTED_SECRET_KEY and DYRECTED_PROJECT_ID (DYRECTED_SITE_ID also works)
  $ npx dyrected deploy

  # Deploy from CI
  $ DYRECTED_SECRET_KEY=... DYRECTED_PROJECT_ID=... npx dyrected deploy
`,
    )
    .action(async (options) => {
      if (skipPreviewBuild(options)) return;
      try {
        await deployProject(options);
      } catch (error: any) {
        if (options.skipOnError) {
          console.warn(chalk.yellow(`\n⚠  Deploy skipped: ${error.message}`));
          return;
        }
        reportDeployError(error);
        process.exit(1);
      }
    });
}
