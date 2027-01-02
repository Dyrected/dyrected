import type { Command } from "commander";
import chalk from "chalk";
import fs from "fs-extra";
import path from "path";
import prompts from "prompts";
import { execSync } from "child_process";
import {
  detectFramework,
  detectPackageManager,
  resolveAppSrcDir,
  type SupportedFramework,
} from "../utils/detect.js";
import { buildAiRules } from "@dyrected/knowledge";
import { runGenerateTypes } from "../utils/type-generator.js";
import {
  type BackendMode,
  buildDbConfig,
  buildStorageConfig,
  buildEnvTemplate,
  buildViteEnvTemplate,
} from "../utils/config-templates.js";
import {
  writeNextFiles,
  writeNuxtFiles,
  writeReactFiles,
  writeVueFiles,
} from "../utils/writers.js";
import { offerSkillInstall } from "../utils/skill-install.js";
import { connectCloudProject, DEFAULT_CLOUD_URL } from "../utils/cloud-signin.js";

function buildAddCommand(
  packageManager: string,
  deps: string[],
  dev = false,
): string {
  if (deps.length === 0) return "";

  const joined = deps.join(" ");
  if (packageManager === "npm")
    return `npm install ${dev ? "--save-dev " : ""}${joined}`.trim();
  if (packageManager === "yarn")
    return `yarn add ${dev ? "--dev " : ""}${joined}`.trim();
  if (packageManager === "bun")
    return `bun add ${dev ? "--dev " : ""}${joined}`.trim();
  return `pnpm add ${dev ? "-D " : ""}${joined}`.trim();
}

function isBackendMode(value: string | undefined): value is BackendMode {
  return value === "cloud" || value === "self-hosted";
}

/** Every deploy builds into `.dyrected/bundles`, which does not belong in the repository. */
async function ignoreBundles(cwd: string) {
  const gitignorePath = path.join(cwd, ".gitignore");
  const current = (await fs.pathExists(gitignorePath)) ? await fs.readFile(gitignorePath, "utf8") : "";
  const entry = ".dyrected/bundles/";
  if (current.split(/\r?\n/).includes(entry)) return;
  const separator = current && !current.endsWith("\n") ? "\n" : "";
  await fs.writeFile(gitignorePath, `${current}${separator}${entry}\n`);
}

/** Points a coding agent's instruction file at the rules, keeping whatever is already in it. */
export async function ensureRulesPointer(filePath: string, content: string) {
  // Claude loads a file through an `@` import; the others are asked to read it.
  const pointer = path.basename(filePath) === "CLAUDE.md"
    ? "@.dyrected/ai-rules.md"
    : "Read and follow `.dyrected/ai-rules.md` for every Dyrected CMS task.";
  if (!(await fs.pathExists(filePath))) {
    await fs.outputFile(filePath, content);
    return;
  }
  const current = await fs.readFile(filePath, "utf8");
  if (current.includes(".dyrected/ai-rules.md")) return;
  await fs.writeFile(filePath, `${current}${current.endsWith("\n") ? "" : "\n"}\n${pointer}\n`);
}

/** Quotes a command so a script's shell hands it to `deploy --cmd` unchanged. */
const quoteCommand = (command: string) => `"${command.replace(/["\\$`]/g, "\\$&")}"`;

/** One step of a script that runs the schema sync older versions of `init` set up. */
const SYNC_STEP =
  /^(?:(?:npx |bunx |pnpm (?:exec )?|yarn )?dyrected(?:@\S+)? sync:schema|node (?:\.\/)?scripts\/run-dyrected-sync\.mjs|(?:npm|pnpm|yarn|bun)(?: run)?(?: -s| --silent)? dyrected:sync-schema)(?: --(?:skip-on-error|skip-types))*(?: *\|\| *true)?$/;

/** One step of a script that runs `dyrected deploy`, directly or through a script alias. */
const DEPLOY_STEP =
  /^(?:(?:npx |bunx |pnpm (?:exec )?|yarn )?dyrected(?:@\S+)? deploy|(?:npm|pnpm|yarn|bun)(?: run)?(?: -s| --silent)? dyrected:deploy)(?! .*--cmd)(?: --(?:skip-on-error|skip-types))*(?: *\|\| *true)?$/;

/** A deploy or sync anywhere in a script, in any spelling. */
const MENTIONS_DEPLOY = /\bdyrected(?:@\S+)? (?:deploy|sync:schema)\b|\bdyrected:(?:deploy|sync-schema)\b|run-dyrected-sync/;

/** Takes the matching `&&` or `;` steps out of a script, leaving the rest as written. */
function removeSteps(script: string, ...patterns: RegExp[]) {
  const parts = script.split(/(\s*(?:&&|;)\s*)/);
  let result = "";
  let movedDirectory = false;
  for (let index = 0; index < parts.length; index += 2) {
    const step = parts[index].trim();
    // After a `cd`, a step belongs to another directory, so it is not ours to move into `build`.
    movedDirectory ||= /^cd /.test(step);
    if (!movedDirectory && patterns.some((pattern) => pattern.test(step))) continue;
    result += result ? parts[index - 1] + parts[index] : parts[index];
  }
  return result;
}

/** Whether a script deploys, directly or through the scripts it runs. */
function deploys(script: string, scripts: Record<string, string>, seen = new Set<string>()): boolean {
  if (MENTIONS_DEPLOY.test(script)) return true;
  return [...script.matchAll(/\b(?:npm|pnpm|yarn|bun)(?: run)?(?: -s| --silent)? ([\w:.-]+)/g)].some(([, name]) => {
    if (!scripts[name] || seen.has(name)) return false;
    seen.add(name);
    return deploys(scripts[name], scripts, seen);
  });
}

/**
 * Wires a Cloud project so its build also deploys, replacing the hooks older versions of `init` added.
 * The deploy wraps `build` because pnpm 8 and earlier do not run `postbuild`.
 */
export async function ensureCloudDeployScripts(cwd: string) {
  const packageJsonPath = path.join(cwd, "package.json");
  if (!(await fs.pathExists(packageJsonPath))) return;

  const pkg = await fs.readJson(packageJsonPath);
  const scripts = { ...(pkg.scripts || {}) } as Record<string, string>;

  scripts["dyrected:deploy"] = "dyrected deploy";

  let needsAttention = false;
  if (scripts.build) {
    const clean = (name: string, ...patterns: RegExp[]) => {
      if (!scripts[name]) return;
      const cleaned = removeSteps(scripts[name], ...patterns);
      if (cleaned) scripts[name] = cleaned;
      else delete scripts[name];
    };
    clean("prebuild", SYNC_STEP, DEPLOY_STEP);
    clean("postbuild", SYNC_STEP, DEPLOY_STEP);
    // A deploy the user wrote into `build` stays; only the old sync is replaced.
    clean("build", SYNC_STEP);

    const build = scripts.build;
    // A deploy we could not take out would run twice, so leave the build for the user to change.
    needsAttention = [scripts.prebuild, scripts.postbuild].some((script) => script && deploys(script, scripts));
    if (build && !needsAttention && !deploys(build, scripts)) {
      scripts.build = `dyrected deploy --cmd ${quoteCommand(build)}`;
    }
  }

  // Deleting a script that another one runs would break the build.
  const legacyName = "dyrected:sync-schema";
  const legacyIsUsed = Object.entries(scripts).some(
    ([name, command]) => name !== legacyName && command.includes(legacyName),
  );
  if (legacyIsUsed) scripts[legacyName] = "dyrected deploy";
  else delete scripts[legacyName];

  pkg.scripts = scripts;
  await fs.writeJson(packageJsonPath, pkg, { spaces: 2 });
  await ignoreBundles(cwd);
  console.log(chalk.green("✔  package.json updated with Dyrected Cloud deploy scripts"));
  if (needsAttention) {
    console.log(chalk.yellow("⚠  Your prebuild or postbuild script already deploys, so build was left as it is."));
    console.log(chalk.yellow('   Remove that step, then set build to: dyrected deploy --cmd "<your build command>"'));
    return;
  }
  console.log(
    scripts.build
      ? chalk.cyan("   Your build now deploys too. Add DYRECTED_SECRET_KEY and DYRECTED_PROJECT_ID to your hosting provider.")
      : chalk.yellow("   No build script found. Run `dyrected deploy` when you change your config."),
  );
}

async function ensureGenerateTypesScript(cwd: string) {
  const packageJsonPath = path.join(cwd, "package.json");
  if (!(await fs.pathExists(packageJsonPath))) return;

  const pkg = await fs.readJson(packageJsonPath);
  const scripts = { ...(pkg.scripts || {}) } as Record<string, string>;
  const scriptName = "dyrected:generate-types";
  const scriptCommand = "dyrected generate:types";

  if (scripts[scriptName] === scriptCommand) return;

  scripts[scriptName] = scriptCommand;
  pkg.scripts = scripts;
  await fs.writeJson(packageJsonPath, pkg, { spaces: 2 });
  console.log(
    chalk.green("✔  package.json updated with Dyrected type generation script"),
  );
}

async function generateInitialTypes(cwd: string) {
  const srcDir = resolveAppSrcDir(cwd);
  const configInSrc = path.join(cwd, srcDir, "dyrected.config.ts");
  const config = (await fs.pathExists(configInSrc))
    ? path.join(srcDir, "dyrected.config.ts")
    : "./dyrected.config.ts";
  const output = path.join(srcDir, "dyrected-types.ts");

  try {
    await runGenerateTypes({ config, output });
  } catch (error: any) {
    console.log(
      chalk.yellow(
        `⚠  Could not generate initial Dyrected types automatically: ${error.message}`,
      ),
    );
    console.log(chalk.cyan("  Run `npm run dyrected:generate-types` after init.\n"));
  }
}

export function registerInit(program: Command) {
  program
    .command("init")
    .description("Bootstrap a new Dyrected CMS project")
    .option(
      "-y, --yes",
      "Skip prompts and use default settings (SQLite + Local Storage)",
    )
    .option(
      "-f, --framework <framework>",
      "Target framework (next, nuxt, react, vue)",
    )
    .option("-b, --backend <backend>", "Backend mode (cloud, self-hosted)")
    .option(
      "-d, --db <adapter>",
      "Database adapter (sqlite, postgres, mysql, mongodb)",
    )
    .option(
      "-s, --storage <adapter>",
      "Storage adapter (local, s3, b2, cloudinary)",
    )
    .option("-p, --path <path>", "Admin dashboard route path", "admin")
    .option(
      "--examples",
      "Also add example Pages and Posts collections, Navigation and Site Settings",
    )
    .option(
      "-o, --overwrite",
      "Overwrite existing config/env files without confirmation",
    )
    .option("--project <id>", "Connect this Dyrected Cloud project (you approve in the browser)")
    .option("--create-project <name>", "Create a Dyrected Cloud project and connect it")
    .option("--skip-signin", "Write empty Cloud values to fill in yourself")
    .option("--url <url>", "Dyrected Cloud API address", DEFAULT_CLOUD_URL)
    .addHelpText(
      "after",
      `
Examples:
  # Interactive setup (detects your framework automatically)
  $ npx dyrected init

  # Dyrected Cloud without prompts: prints a link for you to approve, then fills in the env file
  $ npx dyrected init -y -f next -b cloud --create-project "My site"
  $ npx dyrected init -y -f next -b cloud --project prj_123

  # Dyrected Cloud without signing in
  $ npx dyrected init -y -f next -b cloud --skip-signin

  # Non-interactive self-hosted setup (Next.js, Postgres, S3, custom path)
  $ npx dyrected init -y -f next -b self-hosted -d postgres -s s3 -p custom-admin

After running init:
  1. Check the values in .env or .env.local
  2. Start your dev server
  3. Open the admin path you chose (default: /admin)
`,
    )
    .action(
      async (options: {
        yes?: boolean;
        framework?: string;
        backend?: string;
        db?: string;
        storage?: string;
        path?: string;
        overwrite?: boolean;
        examples?: boolean;
        project?: string;
        createProject?: string;
        skipSignin?: boolean;
        url: string;
      }) => {
        console.log(chalk.bold("\n🚀 Welcome to Dyrected CMS\n"));

        const cwd = process.cwd();
        const detection = await detectFramework(cwd);
        const autoAccept = !!options.yes;
        const forceOverwrite = !!options.overwrite || autoAccept;

        if (detection && !detection.supported) {
          console.log(chalk.yellow(`  Detected framework: ${detection.name}`));
          console.log(
            chalk.red(
              `\n  Dyrected doesn't have a native ${detection.name} integration yet.`,
            ),
          );
          console.log(
            chalk.dim(`  Supported frameworks: Next.js, Nuxt 3, React, Vue`),
          );
          console.log(
            chalk.dim(
              `  You can still use the SDK directly: https://docs.dyrected.com/docs/integrations/sdk\n`,
            ),
          );
          process.exit(0);
        }

        let framework: SupportedFramework;
        const validFrameworks: SupportedFramework[] = [
          "next",
          "nuxt",
          "react",
          "vue",
        ];
        if (
          options.framework &&
          validFrameworks.includes(options.framework as SupportedFramework)
        ) {
          framework = options.framework as SupportedFramework;
        } else if (detection?.supported) {
          const labels: Record<SupportedFramework, string> = {
            next: "Next.js",
            nuxt: "Nuxt 3",
            react: "React",
            vue: "Vue",
          };
          console.log(
            chalk.dim(
              `  Detected framework: ${labels[detection.framework]} — skipping prompt\n`,
            ),
          );
          framework = detection.framework;
        } else if (autoAccept) {
          console.log(
            chalk.dim("  No framework detected. Defaulting to Next.js\n"),
          );
          framework = "next";
        } else {
          const answer = await prompts({
            type: "select",
            name: "framework",
            message: "Which framework are you using?",
            choices: [
              { title: "Next.js", value: "next" },
              { title: "Nuxt 3", value: "nuxt" },
              { title: "React", value: "react" },
              { title: "Vue", value: "vue" },
            ],
          });
          if (!answer.framework) {
            console.log(chalk.yellow("\nAborted."));
            process.exit(0);
          }
          framework = answer.framework;
        }

        const isSpa = framework === "react" || framework === "vue";
        let backend: BackendMode = "cloud";

        if (options.backend && !isBackendMode(options.backend)) {
          console.log(
            chalk.red(
              `\nInvalid backend "${options.backend}". Use "cloud" or "self-hosted".\n`,
            ),
          );
          process.exit(1);
        }

        if (isSpa) {
          if (options.backend === "self-hosted") {
            console.log(
              chalk.red(
                "\nReact and Vue currently connect to Dyrected Cloud only. Use --backend cloud.\n",
              ),
            );
            process.exit(1);
          }
          backend = "cloud";
        } else if (options.backend) {
          backend = options.backend as BackendMode;
        } else if (!autoAccept) {
          const answer = await prompts({
            type: "select",
            name: "backend",
            message: "Where should the Dyrected backend run?",
            choices: [
              {
                title: "Dyrected Cloud (recommended)",
                value: "cloud",
                description:
                  "Use Dyrected-hosted API, database, storage, and auth.",
              },
              {
                title: "Self-hosted in this app",
                value: "self-hosted",
                description:
                  "Run the full backend inside your Next.js or Nuxt app.",
              },
            ],
            initial: 0,
          });
          if (!answer.backend) {
            console.log(chalk.yellow("\nAborted."));
            process.exit(0);
          }
          backend = answer.backend as BackendMode;
        }

        // ── Dyrected Cloud project ────────────────────────────────────────────
        const interactive = !autoAccept && !!process.stdin.isTTY;
        const named = options.project || options.createProject;
        if (options.project && options.createProject) {
          console.log(chalk.red("\nPass --project or --create-project, not both.\n"));
          process.exit(1);
        }
        if (named && options.skipSignin) {
          console.log(chalk.red("\nRemove --skip-signin: --project and --create-project need you to sign in.\n"));
          process.exit(1);
        }
        if (named && backend !== "cloud") {
          console.log(chalk.red("\n--project and --create-project are for Dyrected Cloud. Use --backend cloud.\n"));
          process.exit(1);
        }
        let connectedFile: string | null = null;
        if (backend === "cloud" && !options.skipSignin) {
          if (interactive || named) {
            connectedFile = await connectCloudProject({
              cwd,
              framework,
              apiUrl: options.url.replace(/\/$/, ""),
              projectId: options.project,
              createName: options.createProject,
              interactive,
              overwrite: !!options.overwrite,
            });
            // Someone who named a project and did not get it needs the command to fail.
            if (!connectedFile && named) process.exitCode = 1;
          } else {
            console.log(
              chalk.dim(
                '  To connect a Cloud project here, pass --project <id> or --create-project "Name".\n',
              ),
            );
          }
        }

        let adminPath = options.path || "admin";
        if (!options.path && !autoAccept) {
          const answer = await prompts({
            type: "text",
            name: "adminPath",
            message: "What path should the admin dashboard use?",
            initial: "admin",
            format: (val: string) => val.replace(/^\//, "").replace(/\/$/, ""),
          });
          adminPath = answer.adminPath || "admin";
        }

        let db = "sqlite";
        let storage = "local";

        const validDbs = ["sqlite", "postgres", "mysql", "mongodb"];
        const validStorages = ["local", "s3", "b2", "cloudinary"];

        if (options.db && validDbs.includes(options.db)) {
          db = options.db;
        }
        if (options.storage && validStorages.includes(options.storage)) {
          storage = options.storage;
        }

        if (
          !isSpa &&
          backend === "self-hosted" &&
          !options.db &&
          !options.storage &&
          !autoAccept
        ) {
          const { quickSetup } = await prompts({
            type: "confirm",
            name: "quickSetup",
            message: "Use Quick Setup (SQLite + Local Storage)?",
            initial: true,
          });

          if (!quickSetup) {
            const dbResponse = await prompts({
              type: "select",
              name: "value",
              message: "Which database adapter?",
              choices: [
                { title: "PostgreSQL (recommended)", value: "postgres" },
                { title: "MySQL", value: "mysql" },
                { title: "SQLite (local dev)", value: "sqlite" },
                { title: "MongoDB", value: "mongodb" },
              ],
            });
            db = dbResponse.value;

            const storageResponse = await prompts({
              type: "select",
              name: "value",
              message: "Which storage adapter?",
              choices: [
                { title: "Local filesystem", value: "local" },
                { title: "AWS S3", value: "s3" },
                { title: "Backblaze B2", value: "b2" },
                { title: "Cloudinary", value: "cloudinary" },
              ],
            });
            storage = storageResponse.value;
          }
        }

        let examples = !!options.examples;
        if (!examples && !autoAccept) {
          const answer = await prompts({
            type: "confirm",
            name: "examples",
            message: "Add example content (Pages, Posts, Navigation, Site Settings)?",
            initial: false,
          });
          examples = !!answer.examples;
        }

        const packageManager = detectPackageManager(cwd);

        // ── 1. Install dependencies ────────────────────────────────────────────
        let deps: string;
        const devDeps: string[] = [];
        if (isSpa) {
          const frameworkPkg =
            framework === "react" ? "@dyrected/react" : "@dyrected/vue";
          deps = ["@dyrected/core", "@dyrected/sdk", frameworkPkg].join(" ");
          devDeps.push("dyrected");
        } else {
          const frameworkPkg =
            framework === "next" ? "@dyrected/next" : "@dyrected/nuxt";
          const fullStackDeps = [
            "@dyrected/core",
            "@dyrected/sdk",
            frameworkPkg,
          ];
          if (backend === "self-hosted") {
            fullStackDeps.push(
              `@dyrected/db-${db}`,
              `@dyrected/storage-${storage}`,
            );
          }
          deps = fullStackDeps.join(" ");
          devDeps.push("dyrected");
        }

        console.log(chalk.blue(`\nInstalling ${deps}...`));
        const installCommands = [
          buildAddCommand(packageManager, deps.split(" ")),
          buildAddCommand(packageManager, devDeps, true),
        ].filter(Boolean);
        let installFailed = false;
        try {
          execSync(buildAddCommand(packageManager, deps.split(" ")), {
            cwd,
            stdio: "inherit",
          });
          if (devDeps.length > 0) {
            console.log(
              chalk.blue(
                `Installing ${devDeps.join(" ")} as a dev dependency...`,
              ),
            );
            execSync(buildAddCommand(packageManager, devDeps, true), {
              cwd,
              stdio: "inherit",
            });
          }
        } catch {
          installFailed = true;
          console.log(
            chalk.yellow(
              "\nThe packages did not install. Setup will still write your files.",
            ),
          );
        }

        // ── 2. Write dyrected.config.ts ───────────────────────────────────────
        if (!isSpa || backend === "cloud") {
          const configContent =
            backend === "self-hosted"
              ? buildDyrectedConfig({
                  backend,
                  examples,
                  dbImport: `import { ${db}Adapter } from '@dyrected/db-${db}'`,
                  storageImport: `import { ${
                    {
                      local: "localStorage",
                      s3: "s3Storage",
                      b2: "b2Storage",
                      cloudinary: "cloudinaryStorage",
                    }[storage]
                  } } from '@dyrected/storage-${storage}'`,
                  dbConfig: buildDbConfig(db),
                  storageConfig: buildStorageConfig(storage),
                })
              : buildDyrectedConfig({ backend, examples });

          const configPath = path.join(cwd, "dyrected.config.ts");
          if (await fs.pathExists(configPath)) {
            let overwrite = forceOverwrite;
            if (!forceOverwrite) {
              const answer = await prompts({
                type: "confirm",
                name: "overwrite",
                message: "dyrected.config.ts already exists. Overwrite?",
                initial: false,
              });
              overwrite = answer.overwrite;
            }
            if (!overwrite) {
              console.log(chalk.yellow("Skipping config file."));
            } else {
              await fs.outputFile(configPath, configContent);
              console.log(chalk.green("✔  dyrected.config.ts written"));
            }
          } else {
            await fs.outputFile(configPath, configContent);
            console.log(chalk.green("✔  dyrected.config.ts written"));
          }
        }

        // ── 3. Framework-specific files ────────────────────────────────────────
        if (framework === "next") {
          await writeNextFiles(cwd, adminPath, backend);
        } else if (framework === "nuxt") {
          await writeNuxtFiles(cwd, adminPath, backend);
        } else if (framework === "react") {
          await writeReactFiles(cwd, adminPath);
        } else if (framework === "vue") {
          await writeVueFiles(cwd, adminPath);
        }

        await ensureGenerateTypesScript(cwd);

        if (backend === "cloud") {
          await ensureCloudDeployScripts(cwd);
        }

        // ── 4. .env setup ──────────────────────────────────────────────────────
        const envContent = isSpa
          ? buildViteEnvTemplate()
          : buildEnvTemplate(
              framework as "next" | "nuxt",
              backend,
              db,
              storage,
            );
        const envExamplePath = path.join(cwd, ".env.example");
        await fs.outputFile(envExamplePath, envContent);
        console.log(chalk.green("✔  .env.example written"));

        const envPath = path.join(cwd, ".env");
        await ignoreBundles(cwd);
        if (connectedFile) {
          // The values are in place; empty placeholders beside them would only confuse.
        } else if (await fs.pathExists(envPath)) {
          const existingEnv = await fs.readFile(envPath, "utf-8");
          const missingVars = envContent
            .split("\n")
            .filter((line: string) => {
              if (!line || line.startsWith("#")) return false;
              const key = line.split("=")[0];
              return !existingEnv.includes(`${key}=`);
            })
            .join("\n");

          if (missingVars) {
            let appendEnv = forceOverwrite;
            if (!forceOverwrite) {
              const answer = await prompts({
                type: "confirm",
                name: "appendEnv",
                message:
                  ".env already exists. Append missing Dyrected variables?",
                initial: true,
              });
              appendEnv = answer.appendEnv;
            }
            if (appendEnv) {
              await fs.appendFile(
                envPath,
                `\n# ── Dyrected CMS ──────────────────────────────────────────────────\n${missingVars}`,
              );
              console.log(
                chalk.green("✔  .env file updated with missing variables"),
              );
            }
          } else {
            console.log(
              chalk.dim("ℹ  .env already contains all required variables."),
            );
          }
        } else {
          let createEnv = forceOverwrite;
          if (!forceOverwrite) {
            const answer = await prompts({
              type: "confirm",
              name: "createEnv",
              message: ".env file is missing. Create it now?",
              initial: true,
            });
            createEnv = answer.createEnv;
          }
          if (createEnv) {
            await fs.outputFile(envPath, envContent);
            console.log(chalk.green("✔  .env file created"));
          }
        }

        // Type generation imports the config, which needs the packages.
        if (!installFailed) await generateInitialTypes(cwd);

        // ── AI rules ──────────────────────────────────────────────────────────
        const aiRulesPath = path.join(cwd, ".dyrected", "ai-rules.md");
        if (!(await fs.pathExists(aiRulesPath))) {
          await fs.outputFile(aiRulesPath, buildAiRules());
          console.log(chalk.green("✔  .dyrected/ai-rules.md created"));
        }

        const agentRulePointers = [
          {
            path: path.join(cwd, "AGENTS.md"),
            content:
              "# Project agent instructions\n\nRead and follow `.dyrected/ai-rules.md` for every Dyrected CMS task.\n",
          },
          {
            path: path.join(cwd, "CLAUDE.md"),
            content: "# Project instructions\n\n@.dyrected/ai-rules.md\n",
          },
          {
            path: path.join(cwd, ".github", "copilot-instructions.md"),
            content:
              "# Copilot instructions\n\nRead and follow `.dyrected/ai-rules.md` for every Dyrected CMS task.\n",
          },
          {
            path: path.join(cwd, ".cursor", "rules", "dyrected.mdc"),
            content:
              "---\ndescription: Dyrected CMS project rules\nalwaysApply: true\n---\n\nRead and follow `.dyrected/ai-rules.md` before changing Dyrected configuration or integration code.\n",
          },
        ];
        for (const pointer of agentRulePointers) {
          await ensureRulesPointer(pointer.path, pointer.content);
        }

        // ── Done ───────────────────────────────────────────────────────────────
        if (installFailed) {
          console.log(chalk.bold.red("\n✖ Dyrected is not ready yet: the packages did not install."));
          console.log(chalk.cyan("  Fix the error above, then run:"));
          for (const command of installCommands) console.log(chalk.cyan(`  ${command}`));
          console.log(chalk.cyan("  npm run dyrected:generate-types"));
          console.log(chalk.cyan("  npx dyrected doctor\n"));
          process.exitCode = 1;
          return;
        }
        console.log(chalk.bold.green("\n✅ Dyrected is ready!\n"));
        if (connectedFile) {
          const steps = [
            `Add the values in ${connectedFile} to your hosting provider`,
            ...(isSpa ? [`Add a route for /${adminPath} in your router config`] : []),
            "Start your dev server, then run npm run dyrected:deploy",
          ];
          steps.forEach((step, index) => console.log(chalk.cyan(`  ${index + 1}. ${step}`)));
          console.log();
        } else if (isSpa) {
          console.log(
            chalk.cyan(
              `  1. Set DYRECTED_URL, DYRECTED_API_KEY, DYRECTED_PROJECT_ID, and DYRECTED_SECRET_KEY (for deploy) in .env and your host`,
            ),
          );
          console.log(
            chalk.cyan(
              `  2. Set VITE_DYRECTED_URL, VITE_DYRECTED_API_KEY, and VITE_DYRECTED_PROJECT_ID in .env`,
            ),
          );
          console.log(
            chalk.cyan(
              "  3. Run npm run dyrected:deploy after editing dyrected.config.ts",
            ),
          );
          console.log(
            chalk.cyan(
              "  4. Run npm run dyrected:generate-types after schema changes to refresh the generated file",
            ),
          );
          console.log(
            chalk.cyan(
              `  5. Add a route for /${adminPath} in your router config`,
            ),
          );
          console.log(
            chalk.cyan("  6. Start your dev server and open the admin route\n"),
          );
        } else if (backend === "cloud") {
          console.log(
            chalk.cyan(
              `  1. Set DYRECTED_URL, DYRECTED_API_KEY, DYRECTED_PROJECT_ID, and DYRECTED_SECRET_KEY (for deploy) in .env and your host`,
            ),
          );
          console.log(
            chalk.cyan(
              `  2. Set ${framework === "next" ? "NEXT_PUBLIC" : "NUXT_PUBLIC"}_DYRECTED_URL, ${framework === "next" ? "NEXT_PUBLIC" : "NUXT_PUBLIC"}_DYRECTED_API_KEY, and ${framework === "next" ? "NEXT_PUBLIC" : "NUXT_PUBLIC"}_DYRECTED_PROJECT_ID in .env`,
            ),
          );
          console.log(
            chalk.cyan(
              "  3. Run npm run dyrected:generate-types after schema changes to refresh the generated file",
            ),
          );
          console.log(
            chalk.cyan(
              `  4. Open http://localhost:3000/${adminPath} and run npm run dyrected:deploy\n`,
            ),
          );
        } else {
          console.log(
            chalk.cyan(`  1. Configure your environment variables in .env`),
          );
          console.log(
            chalk.cyan(
              `  2. Open http://localhost:3000/${adminPath} to start managing content.`,
            ),
          );
          console.log(
            chalk.cyan(
              "  3. Run npm run dyrected:generate-types after schema changes to refresh your typed contract file\n",
            ),
          );
        }

        await offerSkillInstall({ cwd, autoAccept });
      },
    );
}

export function buildDyrectedConfig(options: {
  backend: BackendMode;
  dbImport?: string;
  storageImport?: string;
  dbConfig?: string;
  storageConfig?: string;
  examples?: boolean;
}): string {
  const configLines = options.examples
    ? [`  collections: [Admins, Media, Pages, Posts],`, `  globals: [Navigation, Settings],`]
    : [`  collections: [Admins, Media],`, `  globals: [],`];
  if (options.backend === "self-hosted") {
    configLines.push(
      `  db: ${options.dbConfig},`,
      `  storage: ${options.storageConfig},`,
    );
  }

  const imports = [
    "defineCollection",
    "defineConfig",
    "defineTextField",
    "defineSelectField",
    ...(options.examples
      ? ["defineGlobal", "defineTextareaField", "defineRichTextField", "defineRelationshipField", "defineArrayField"]
      : []),
  ];

  const exampleContent = `const Pages = defineCollection({
  slug: 'pages',
  labels: { singular: 'Page', plural: 'Pages' },
  access: publicRead,
  admin: {
    icon: 'FileText',
    useAsTitle: 'title',
    // Jexl expression evaluated against the document (+ siteUrl). Relative
    // results are prefixed with your site URL automatically.
    previewUrl: "slug == 'home' ? '/' : '/' + slug",
  },
  fields: [
    defineTextField({ name: 'title', required: true }),
    defineTextField({ name: 'slug', required: true }),
    defineRichTextField({ name: 'content' }),
    defineRelationshipField({ name: 'featuredImage', relationTo: 'media' }),
  ],
})

const Posts = defineCollection({
  slug: 'posts',
  labels: { singular: 'Post', plural: 'Posts' },
  admin: { icon: 'Newspaper', useAsTitle: 'title' },
  access: publicRead,
  fields: [
    defineTextField({ name: 'title', required: true }),
    defineRichTextField({ name: 'content' }),
    defineRelationshipField({ name: 'featuredImage', relationTo: 'media' }),
  ],
})

// ── Globals ───────────────────────────────────────────────────────────────

const Navigation = defineGlobal({
  slug: 'navigation',
  label: 'Navigation',
  admin: { icon: 'Menu' },
  access: { read: true, update: 'user != null' },
  fields: [
    defineArrayField({
      name: 'menuItems',
      fields: [
        defineTextField({ name: 'label' }),
        defineRelationshipField({ name: 'link', relationTo: 'pages' }),
      ],
    }),
  ],
})

const Settings = defineGlobal({
  slug: 'settings',
  label: 'Site Settings',
  admin: { icon: 'Settings' },
  access: { read: true, update: 'user != null' },
  fields: [
    defineTextField({ name: 'siteName' }),
    defineRelationshipField({ name: 'logo', relationTo: 'media' }),
    defineTextareaField({ name: 'footerText' }),
  ],
})

`;

  return `import {
${imports.map((name) => `  ${name},`).join("\n")}
} from '@dyrected/core'
${options.dbImport ? `${options.dbImport}\n` : ""}${options.storageImport ? options.storageImport : ""}

// ── Access ────────────────────────────────────────────────────────────────
// A collection or global with no \`access\` rule is open to anyone who can reach
// the API. These rules are the starting point: the public can read content,
// and only signed-in users can change it. Loosen or tighten them per collection.
// Use \`false\` to turn an operation off entirely.

const publicRead = {
  read: true,
  create: 'user != null',
  update: 'user != null',
  delete: 'user != null',
}

// ── Admin Auth ────────────────────────────────────────────────────────────
// Reserved collection — sole login gateway for the Dyrected dashboard.
// Email + password are auto-managed; declare only extra fields here.
//
// Accounts are private: only administrators can list, create, edit or delete
// them, and only administrators can choose a role. New accounts default to
// \`editor\`; the first account created during setup is made an admin.

const Admins = defineCollection({
  slug: '__admins',
  labels: { singular: 'Admin', plural: 'Admins' },
  auth: true,
  admin: { icon: 'Users', useAsTitle: 'name' },
  access: {
    read: "'admin' in user.roles",
    create: "'admin' in user.roles",
    update: "'admin' in user.roles",
    delete: "'admin' in user.roles",
  },
  fields: [
    defineTextField({ name: 'name', required: true }),
    defineSelectField({
      name: 'roles',
      options: ['admin', 'editor'],
      defaultValue: 'editor',
      access: {
        create: "'admin' in user.roles",
        update: "'admin' in user.roles",
      },
    }),
  ],
})

// ── Collections ──────────────────────────────────────────────────────────

const Media = defineCollection({
  slug: 'media',
  labels: { singular: 'Media', plural: 'Media' },
  upload: true,
  admin: { icon: 'Image', useAsTitle: 'alt' },
  access: publicRead,
  fields: [
    defineTextField({ name: 'alt' }),
  ],
})

${options.examples ? exampleContent : ""}// ── Config ────────────────────────────────────────────────────────────────

export default defineConfig({
${configLines.join("\n")}
})
`;
}
