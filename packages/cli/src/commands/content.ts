import type { Command } from "commander";
import chalk from "chalk";
import fs from "fs-extra";
import path from "path";
import { createJiti } from "jiti";
import { applyPlugins, type DyrectedConfig } from "@dyrected/core";
import { serverUrl } from "../utils/api-headers.js";
import { resolveAppSrcDir } from "../utils/detect.js";
import { loadCommandEnv } from "../utils/env.js";
import { applyImport, describeStep, diffContent, exportContent, parseContentFile, planImport } from "../content/operations.js";
import { apiSource, databaseSource, type ContentSource } from "../content/source.js";

export interface ContentOptions {
  config?: string;
  envPath?: string;
  url?: string;
}

export async function openContent(options: ContentOptions, cwd = process.cwd()): Promise<{ config: DyrectedConfig; source: ContentSource }> {
  await loadCommandEnv({ cwd, envPath: options.envPath });
  const inSrc = path.join(resolveAppSrcDir(cwd), "dyrected.config.ts");
  const relative = options.config || (fs.existsSync(path.join(cwd, inSrc)) ? inSrc : "./dyrected.config.ts");
  const configPath = path.resolve(cwd, relative);
  if (!fs.existsSync(configPath)) throw new Error(`Could not find a config at "${relative}". Pass one with --config.`);
  const module = (await createJiti(configPath).import(configPath)) as any;
  const config = applyPlugins(module.default || module) as DyrectedConfig;

  // A Cloud project has no database in its config, so its content is only reachable through its API.
  if (config.db && !options.url) return { config, source: databaseSource(config) };
  const url = options.url || serverUrl(process.env);
  if (!url) throw new Error("No database in your config and no server address. Set DYRECTED_URL, or pass --url.");
  const token = process.env.DYRECTED_TOKEN;
  if (!token) {
    throw new Error(
      `Reading content from ${url} needs a sign-in. Set DYRECTED_TOKEN to an admin's sign-in token: https://dyrected.com/docs/reference/cli#get-a-sign-in-token`,
    );
  }
  return { config, source: apiSource({ url, token, env: process.env }) };
}

const shown = (value: unknown) => {
  const text = JSON.stringify(value) ?? "nothing";
  return text.length > 80 ? `${text.slice(0, 77)}...` : text;
};

async function writeJson(file: string, value: unknown) {
  await fs.outputFile(path.resolve(file), `${JSON.stringify(value, null, 2)}\n`);
}

/**
 * Runs a command and reports a failure without a stack trace. The process is left to end by itself, so audit
 * entries and events still being written get there. A database pool that stays open is closed after a while.
 */
function run(work: () => Promise<void>) {
  return work()
    .catch((error: Error) => {
      console.error(chalk.red(`Error: ${error.message}`));
      process.exitCode = 1;
    })
    .finally(() => {
      setTimeout(() => process.exit(), 15_000).unref();
    });
}

const count = (total: number, noun: string) => `${total} ${noun}${total === 1 ? "" : "s"}`;

export function registerContent(program: Command) {
  const content = program.command("content").description("Back up, compare and restore the content your site is showing");
  const withSource = (command: Command) =>
    command
      .option("-c, --config <path>", "Path to your dyrected.config.ts")
      .option("--env-path <path>", "Path to an env file to load first")
      .option("-u, --url <url>", "Work through a server or Cloud API instead of the database (needs DYRECTED_TOKEN)");

  withSource(content.command("export"))
    .description("Save your content to a JSON file. Accounts and the files behind uploads are not included")
    .option("-o, --out <file>", "File to write", "content-backup.json")
    .option("--only <slugs...>", "Only these collections and globals")
    .action((options) =>
      run(async () => {
        const { config, source } = await openContent(options);
        const file = await exportContent(config, source, options.only);
        await writeJson(options.out, file);
        const documents = Object.values(file.collections).reduce((total, docs) => total + docs.length, 0);
        console.log(chalk.green(`✔  Saved ${count(Object.keys(file.globals).length, "global")} and ${count(documents, "document")} from ${source.label} to ${options.out}`));
      }),
    );

  withSource(content.command("import"))
    .description("Write a content file back. Creates and updates, never deletes")
    .argument("<file>", "A file from `content export` or `content diff --out`")
    .option("--yes", "Apply the changes. Without it, they are only listed")
    .action((input: string, options) =>
      run(async () => {
        const { config, source } = await openContent(options);
        const file = parseContentFile(await fs.readJson(path.resolve(input)));
        const steps = await planImport(config, source, file);
        if (steps.length === 0) return console.log(`Nothing to change: ${source.label} already matches ${input}.`);
        for (const step of steps) console.log(`  ${describeStep(step)}`);
        if (!options.yes) {
          return console.log(`\n${steps.length} changes to ${source.label}. Nothing was written. Export a backup, then add --yes.`);
        }
        await applyImport(source, steps);
        console.log(chalk.green(`✔  ${steps.length} changes written to ${source.label}`));
      }),
    );

  withSource(content.command("diff"))
    .description("Show where stored content differs from initialData in your config")
    .option("-o, --out <file>", "Also write the code's values to a file you can edit and import")
    .action((options) =>
      run(async () => {
        const { config, source } = await openContent(options);
        const result = await diffContent(config, source);
        for (const difference of result.differences) {
          console.log(`${chalk.bold(difference.path)}\n   stored  ${shown(difference.stored)}\n   code    ${shown(difference.code)}`);
        }
        for (const note of result.notCompared) console.log(chalk.gray(`- ${note}`));
        if (result.differences.length === 0) return console.log(`No differences found in ${source.label}.`);
        console.log(`\nThe site shows the stored values. initialData only fills content that is empty, once.`);
        if (options.out) {
          await writeJson(options.out, result.changes);
          console.log(`Wrote the code's values to ${options.out}. To use them: dyrected content import ${options.out}`);
        }
      }),
    );

  content.addHelpText(
    "after",
    `
Examples:
  # Back up before a deploy
  $ npx dyrected content export --out backup.json

  # See which copy you changed in code but the site still doesn't show
  $ npx dyrected content diff --out new-copy.json
  $ npx dyrected content import new-copy.json          # lists the changes
  $ npx dyrected content import new-copy.json --yes    # writes them
`,
  );
}
