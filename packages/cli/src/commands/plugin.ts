import type { Command } from "commander";
import chalk from "chalk";
import fs from "fs-extra";
import path from "path";
import { execSync } from "child_process";
import { createJiti } from "jiti";
import { detectFramework, detectPackageManager, resolveAppSrcDir } from "../utils/detect.js";
import { loadCommandEnv } from "../utils/env.js";
import { addPluginToConfig, adminInstructions, optionsStub, readPluginPackage } from "../utils/plugin-add.js";
import { runGenerateTypes } from "../utils/type-generator.js";
import { createPlugin, type PluginAdminKind } from "../utils/plugin-create.js";

function addCommand(packageManager: string, name: string): string {
  if (packageManager === "npm") return `npm install ${name}`;
  return `${packageManager} add ${name}`;
}

export function registerPlugin(program: Command) {
  const plugin = program.command("plugin").description("Create, install and manage Dyrected plugins");

  plugin
    .command("create <name>")
    .description("Create a new plugin package, with a working collection, an admin page and tests")
    .option("--admin <kind>", "How the admin screens are written: react, vue or none", "react")
    .option("--scope <scope>", "An npm scope for the package name, such as @acme")
    .option("--dir <path>", "Where to create it. Defaults to ./<name>")
    .addHelpText(
      "after",
      `
Examples:
  $ npx dyrected plugin create reviews
  $ npx dyrected plugin create audit-log --admin vue --scope @acme
  $ npx dyrected plugin create webhooks --admin none --dir packages/plugin-webhooks

The plugin is made of three folders under src/: shared (logic both sides use), server (the plugin itself) and
admin (the screens). \`npm test\` fails if one of them imports what it must not.
`,
    )
    .action(async (name: string, options) => {
      try {
        const result = await createPlugin({ cwd: process.cwd(), name, admin: options.admin as PluginAdminKind, scope: options.scope, dir: options.dir });
        console.log(chalk.green(`✔ Created ${result.packageName} in ${result.relativeDir}`));
        console.log(`\nNext:\n  cd ${result.relativeDir}\n  ${detectPackageManager(result.dir)} install\n  ${detectPackageManager(result.dir)} run build\n  ${detectPackageManager(result.dir)} test\n`);
        console.log(`Then add it to an app with:\n  import { ${result.exportName} } from "${result.packageName}";\n  plugins: [${result.exportName}()]\n`);
      } catch (error: any) {
        console.error(chalk.red(`\nError: ${error.message}`));
        process.exit(1);
      }
    });

  plugin
    .command("add <package>")
    .description("Install a plugin, add it to dyrected.config.ts and regenerate types")
    .option("-c, --config <path>", "Path to your dyrected.config.ts")
    .option("--env-path <path>", "Path to an env file to load first")
    .option("--no-install", "Do not install the package (it is already in node_modules)")
    .addHelpText(
      "after",
      `
Examples:
  $ npx dyrected plugin add @dyrected/plugin-notifications
  $ npx dyrected plugin add @acme/dyrected-plugin-reviews --no-install
`,
    )
    .action(async (name: string, options) => {
      try {
        const cwd = process.cwd();
        await loadCommandEnv({ cwd, envPath: options.envPath });
        const srcDir = resolveAppSrcDir(cwd);
        const configRelative = options.config ?? (fs.existsSync(path.join(cwd, srcDir, "dyrected.config.ts")) ? path.join(srcDir, "dyrected.config.ts") : "./dyrected.config.ts");
        const configPath = path.resolve(cwd, configRelative);
        if (!(await fs.pathExists(configPath))) throw new Error(`Config file not found at ${configRelative}.`);

        if (options.install) {
          console.log(chalk.blue(`Installing ${name}...`));
          execSync(addCommand(detectPackageManager(cwd), name), { cwd, stdio: "inherit" });
        }

        const info = await readPluginPackage(cwd, name);

        // Calling the plugin with no options shows what it asks for, so the stub lists the right fields.
        let schema;
        let adminEntry: string | undefined;
        try {
          const mod = (await createJiti(configPath).import(name)) as Record<string, any>;
          const created = mod[info.exportName]?.();
          schema = created?.optionsSchema;
          adminEntry = created?.adminEntry;
        } catch {
          // Without the schema the plugin is added with no options, and its own error says what is missing.
        }

        const patched = addPluginToConfig(await fs.readFile(configPath, "utf8"), {
          packageName: name,
          exportName: info.exportName,
          options: optionsStub(schema),
        });
        if ("error" in patched) {
          console.log(chalk.yellow(`\n${patched.error} Add this yourself:\n`));
          console.log(`  import { ${info.exportName} } from "${name}";\n  plugins: [${info.exportName}()]\n`);
          return;
        }
        if (!patched.changed) {
          console.log(chalk.green(`✔ ${info.exportName}() is already in ${configRelative}.`));
        } else {
          await fs.writeFile(configPath, patched.content);
          console.log(chalk.green(`✔ Added ${info.exportName}() to ${configRelative}`));
        }

        try {
          await runGenerateTypes({ config: configRelative, output: path.join(srcDir, "dyrected-types.ts") });
        } catch (error: any) {
          console.log(chalk.yellow(`\nCould not regenerate types yet: ${error.message}\nFill in the plugin's options, then run \`npx dyrected generate:types\`.`));
        }

        const detected = await detectFramework(cwd);
        const framework = detected?.supported ? detected.framework : undefined;
        for (const line of adminInstructions(framework, adminEntry, info.exportName)) console.log(chalk.cyan(line));
      } catch (error: any) {
        console.error(chalk.red(`\nError: ${error.message}`));
        process.exit(1);
      }
    });
}
