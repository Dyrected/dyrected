#!/usr/bin/env node
import { Command } from "commander";
import { registerInit } from "./commands/init.js";
import { registerGenerateTypes } from "./commands/generate-types.js";
import { registerGenerateAiRules } from "./commands/generate-ai-rules.js";
import { registerSyncSchema } from "./commands/sync-schema.js";
import { registerUpgrade } from "./commands/upgrade.js";
import { registerNav } from "./commands/nav.js";
import { registerDoctor } from "./commands/doctor.js";
import { registerBundle } from "./commands/bundle.js";
import { registerDeploy, splitBuildArgs } from "./commands/deploy.js";
import { registerSecrets } from "./commands/secrets.js";
import { registerPlugin } from "./commands/plugin.js";
import { registerContent } from "./commands/content.js";

const program = new Command();
program
  .name("dyrected")
  .description("Dyrected CMS CLI tool")
  .version("0.0.1")
  .addHelpText(
    "after",
    `
Commands:
  init              Bootstrap Dyrected in your project (interactive)
  upgrade           Upgrade Dyrected packages in the current package or the whole workspace
  generate:types    Generate TypeScript interfaces from your schema
  generate:ai-rules Generate canonical instructions for AI coding tools
  sync:schema       Deprecated: runs deploy
  nav pull          Pull UI navigation preferences into dyrected.config.ts
  nav push          Push code navigation to remote/server preferences
  doctor            Check health and diagnostics of your Dyrected configuration
  bundle            Build the deployable bundle and check Cloud compatibility
  deploy            Bundle your config and deploy it to your Cloud project
  secrets           Manage secrets your deployed functions read as process.env
  plugin            Create a plugin (plugin create) or add one to your config (plugin add)

Run \`npx dyrected <command> --help\` for detailed usage and examples.
`,
  );

registerInit(program);
registerUpgrade(program);
registerGenerateTypes(program);
registerGenerateAiRules(program);
registerSyncSchema(program);
registerNav(program);
registerDoctor(program);
registerBundle(program);
const { argv, buildArgs } = splitBuildArgs(process.argv);
registerDeploy(program, buildArgs);
registerSecrets(program);
registerPlugin(program);
registerContent(program);

program.parse(argv);
