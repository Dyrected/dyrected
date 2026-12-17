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

function addCommand(packageManager: string, name: string): string {
  if (packageManager === "npm") return `npm install ${name}`;
  return `${packageManager} add ${name}`;
}

export function registerPlugin(program: Command) {
  const plugin = program.command("plugin").description("Install and manage Dyrected plugins");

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
