import chalk from "chalk";
import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import prompts from "prompts";
import { execSync } from "node:child_process";

export const SKILL_INSTALL_COMMAND = "npx skills add dyrected/agent-skills@dyrected";

/** Where the common coding agents keep their skills, in a project or in the home folder. */
const SKILL_FOLDERS = [".claude/skills", ".agents/skills", ".cursor/skills"];

/** An older copy is a lone `SKILL.md`, so only one with references counts. */
export async function hasDyrectedSkill(cwd: string, home = os.homedir()): Promise<boolean> {
  for (const root of [cwd, home]) {
    for (const folder of SKILL_FOLDERS) {
      if (await fs.pathExists(path.join(root, folder, "dyrected", "references"))) return true;
    }
  }
  return false;
}

/**
 * Offers to install the Dyrected skill. It asks only when someone is there to
 * answer: with `--yes` or without a terminal it prints the command and downloads
 * nothing.
 */
export async function offerSkillInstall(options: {
  cwd: string;
  autoAccept: boolean;
  interactive?: boolean;
  home?: string;
}): Promise<void> {
  const { cwd, autoAccept, home } = options;
  const interactive = options.interactive ?? Boolean(process.stdin.isTTY);
  if (await hasDyrectedSkill(cwd, home)) return;

  const showCommand = () => console.log(chalk.cyan(`  ${SKILL_INSTALL_COMMAND}\n`));
  console.log(chalk.bold.magenta("🤖 Using a coding agent?"));

  if (autoAccept || !interactive) {
    console.log(chalk.dim("  The Dyrected skill shows it how to build with Dyrected:"));
    showCommand();
    return;
  }

  const answer = await prompts({
    type: "confirm",
    name: "install",
    message: "Install the Dyrected skill, so your agent knows how to build with Dyrected?",
    initial: true,
  });
  if (!answer.install) {
    console.log(chalk.dim("  You can install it later:"));
    showCommand();
    return;
  }

  try {
    execSync(SKILL_INSTALL_COMMAND, { cwd, stdio: "inherit" });
  } catch {
    // The project is already set up, so a failed download must not fail `init`.
    console.log(chalk.yellow("⚠  The skill was not installed. Run this to try again:"));
    showCommand();
  }
}
