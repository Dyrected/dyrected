import type { Command } from "commander";
import chalk from "chalk";
import fs from "fs-extra";
import path from "path";
import { spawnSync } from "child_process";
import { buildBundle } from "../utils/bundle/build-bundle.js";
import { hasBlockingFindings } from "../utils/bundle/compat-check.js";
import { cloudRequest, CloudRequestError, resolveCloudTarget, type CloudTarget } from "../utils/cloud-client.js";
import { loadCommandEnv } from "../utils/env.js";
import { describeDeployStatus, getDeployStatus } from "../utils/deploy-status.js";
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

/**
 * `deploy --check`: says whether Cloud runs this config, without uploading. Returns the exit code, so CI
 * can stop when the live schema is behind.
 */
export async function checkDeployment(options: DeployOptions, cwd = process.cwd()): Promise<number> {
  await loadCommandEnv({ cwd, envPath: options.envPath });
  const target = await resolveCloudTarget(options, cwd);
  const configRelative = options.config || resolveConfigPath(cwd, resolveAppSrcDir(cwd));
  const configPath = path.resolve(cwd, configRelative);
  if (!fs.existsSync(configPath)) throw new Error(`Could not find a config at "${configRelative}". Pass one with --config.`);

  const status = await getDeployStatus(target, { configPath, components: options.components });
  if (status.state === "current") {
    console.log(chalk.green(`✔  ${describeDeployStatus(status)}`));
    return 0;
  }
  console.error(chalk.red(`✖  ${describeDeployStatus(status)}`));
  if (status.state !== "unknown") console.error(chalk.gray("   → npx dyrected deploy"));
  return 1;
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

/**
 * Whether this environment holds a key that can deploy. `DYRECTED_API_KEY` usually holds the publishable key, which
 * cannot, so it only counts when it holds a secret one.
 */
function hasDeployKey(options: DeployOptions): boolean {
  return Boolean(options.apiKey || process.env.DYRECTED_SECRET_KEY || process.env.DYRECTED_API_KEY?.startsWith("dy_sk_"));
}

/**
 * Splits the command line at `deploy --cmd <command>`. Whatever follows belongs to the build, because package
 * managers append a script's arguments to its end: `npm run build -- --mode staging` must reach the build tool.
 */
export function splitBuildArgs(argv: string[]): { argv: string[]; buildArgs: string[] } {
  const deploy = argv.indexOf("deploy", 2);
  const flag = argv.findIndex((arg, index) => index > deploy && (arg === "--cmd" || arg.startsWith("--cmd=")));
  if (deploy !== 2 || flag === -1) return { argv, buildArgs: [] };

  const end = argv[flag] === "--cmd" ? flag + 2 : flag + 1;
  const rest = argv.slice(end);
  return { argv: argv.slice(0, end), buildArgs: rest[0] === "--" ? rest.slice(1) : rest };
}

function quoteArg(arg: string) {
  if (/^[\w@+=:,./-]+$/.test(arg)) return arg;
  return process.platform === "win32" ? `"${arg.replace(/"/g, '\\"')}"` : `'${arg.replace(/'/g, `'\\''`)}'`;
}

/**
 * `deploy --cmd`: runs the app's build, then deploys, so a production build keeps the live project up to date.
 * Preview builds and environments without a secret key only build.
 *
 * @returns The exit code: the build's own when it fails, 1 when the deploy fails, and 0 otherwise.
 */
export async function buildThenDeploy(
  options: DeployOptions & { cmd: string; skipOnError?: boolean },
  { cwd = process.cwd(), deploy = deployProject }: { cwd?: string; deploy?: (options: DeployOptions, cwd: string) => Promise<unknown> } = {},
): Promise<number> {
  // Read before env files are loaded, so only what the host itself set counts.
  const preview = previewBuild();

  const build = spawnSync(options.cmd, { cwd, shell: true, stdio: "inherit" });
  if (build.status !== 0) return build.status ?? 1;

  if (preview) {
    console.log(chalk.gray(`Built. Not deploying from a ${preview} build. Run \`dyrected deploy\` to deploy it anyway.`));
    return 0;
  }

  // After the build, which loads its own env files in its own way.
  await loadCommandEnv({ cwd, envPath: options.envPath });
  if (!hasDeployKey(options)) {
    console.log(chalk.yellow("Built. Not deploying, because DYRECTED_SECRET_KEY is not set in this environment."));
    return 0;
  }

  try {
    await deploy(options, cwd);
    return 0;
  } catch (error: any) {
    if (options.skipOnError) {
      console.warn(chalk.yellow(`\n⚠  Deploy skipped: ${error.message}`));
      return 0;
    }
    reportDeployError(error);
    return 1;
  }
}

export function registerDeploy(program: Command, buildArgs: string[] = []) {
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
    .option("--check", "Upload nothing; exit with a non-zero code unless Cloud is already running this config")
    .option("--cmd <command>", "Build your app with this command first, then deploy if a secret key is set. Put it last: later arguments go to the build")
    .option("--skip-on-error", "For build hooks: warn instead of failing, and do nothing in Vercel or Netlify preview builds")
    .addHelpText(
      "after",
      `
Builds a bundle, checks it will run in Cloud, uploads it, and makes it live. Cloud loads it in the sandbox
before activating, so a bundle that cannot start is rejected and your current code keeps running.
Uploading identical code again just makes it live again, which is how you roll back (or use the dashboard).

Examples:
  # Use as your build script: builds the app, then deploys. Previews and builds without a secret key only build
  $ npx dyrected deploy --cmd "next build"

  # Deploy using DYRECTED_SECRET_KEY and DYRECTED_PROJECT_ID (DYRECTED_SITE_ID also works)
  $ npx dyrected deploy

  # Fail a CI job when the live project is behind this config
  $ npx dyrected deploy --check

  # Deploy from CI
  $ DYRECTED_SECRET_KEY=... DYRECTED_PROJECT_ID=... npx dyrected deploy
`,
    )
    .action(async (options) => {
      if (options.check) {
        const extra = options.cmd !== undefined ? "--cmd" : options.skipOnError ? "--skip-on-error" : null;
        if (extra) {
          console.error(chalk.red(`--check only compares, so it cannot be used with ${extra}. Remove ${extra} or --check.`));
          process.exitCode = 1;
          return;
        }
        try {
          process.exitCode = await checkDeployment(options);
        } catch (error: any) {
          reportDeployError(error);
          process.exitCode = 1;
        }
        return;
      }
      if (options.cmd !== undefined) {
        // An empty command would otherwise deploy without building, past the preview and secret key checks.
        if (!options.cmd.trim()) {
          console.error(chalk.red("--cmd needs your build command, such as --cmd \"next build\"."));
          process.exitCode = 1;
          return;
        }
        process.exitCode = await buildThenDeploy({ ...options, cmd: [options.cmd, ...buildArgs.map(quoteArg)].join(" ") });
        return;
      }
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
