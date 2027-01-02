/**
 * Connects a Dyrected Cloud project from `init`. The person approves a short code in the browser, and the project's
 * values go straight into a git-ignored env file. No key is printed.
 */
import { execFileSync, spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import chalk from "chalk";
import fs from "fs-extra";
import prompts from "prompts";
import type { SupportedFramework } from "./detect.js";

export const DEFAULT_CLOUD_URL = "https://cloud.dyrected.com";

const PUBLIC_PREFIX: Record<SupportedFramework, string> = {
  next: "NEXT_PUBLIC_",
  nuxt: "NUXT_PUBLIC_",
  react: "VITE_",
  vue: "VITE_",
};
const TECH_STACK: Record<SupportedFramework, string> = { next: "nextjs", nuxt: "nuxt", react: "react", vue: "vue" };

/** Nuxt does not read `.env.local`. */
export const envFileFor = (framework: SupportedFramework) => (framework === "nuxt" ? ".env" : ".env.local");

interface Project {
  id: string;
  name: string;
  publishableKey: string;
}

export interface ConnectOptions {
  cwd: string;
  framework: SupportedFramework;
  apiUrl: string;
  /** `--project` */
  projectId?: string;
  /** `--create-project` */
  createName?: string;
  /** Whether a person is there to answer questions. */
  interactive: boolean;
  overwrite: boolean;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<unknown>;
  openBrowser?: (url: string) => void;
}

/** A failure with a message that already says what to do. */
class SignInError extends Error {}

function openInBrowser(url: string) {
  const [command, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? ["rundll32", ["url.dll,FileProtocolHandler", url]]
        : ["xdg-open", [url]];
  // No browser here is normal on a server: the link is already on screen.
  spawn(command as string, args as string[], { stdio: "ignore", detached: true })
    .on("error", () => {})
    .unref();
}

async function call(
  send: typeof fetch,
  apiUrl: string,
  route: string,
  init: { body?: unknown; token?: string } = {},
): Promise<{ status: number; data: any }> {
  let res: Response;
  try {
    res = await send(`${apiUrl}/cloud/cli${route}`, {
      method: init.body === undefined ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
  } catch {
    throw new SignInError(`Could not reach ${apiUrl}. Check your connection, or pass --url with your Dyrected Cloud address.`);
  }
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

const failure = (data: any, status: number) => {
  const message: string = data?.message || `Dyrected Cloud answered ${status}.`;
  // A message from Cloud that already says what to do is left as it is.
  return new SignInError(/`|--|http|Ask /.test(message) ? message : `${message} Run \`npx dyrected init\` again, and check --url.`);
};

/** Shows the code, opens the approval page and waits for the answer. Returns the ten-minute pass. */
async function approve(options: ConnectOptions): Promise<string> {
  const send = options.fetch ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const started = await call(send, options.apiUrl, "/requests", { body: { computer: os.hostname() } });
  if (started.status !== 200) throw failure(started.data, started.status);
  const { deviceCode, code, verificationUrl, expiresIn, interval } = started.data;

  console.log(chalk.bold("\nConnect your Dyrected Cloud project"));
  console.log(`  Open: ${chalk.cyan(verificationUrl)}`);
  console.log(`  Code: ${chalk.bold(code)}`);
  console.log(chalk.dim("  Sign in or create an account there, check the code, then choose Approve. Waiting…"));
  // Only a web address is handed to the system opener.
  if (/^https?:\/\/[^\s"]+$/.test(verificationUrl)) (options.openBrowser ?? openInBrowser)(verificationUrl);

  let wait = (interval || 5) * 1000;
  for (let waited = 0; waited < (expiresIn || 600) * 1000; waited += wait) {
    await sleep(wait);
    const answer = await call(send, options.apiUrl, "/token", { body: { deviceCode } }).catch(() => null);
    if (!answer || answer.status === 202 || answer.status >= 500) continue;
    if (answer.status === 429) {
      wait += 5000;
      continue;
    }
    if (answer.status !== 200) throw failure(answer.data, answer.status);
    console.log(chalk.green("✔  Approved"));
    return answer.data.token;
  }
  throw new SignInError("The code expired. Run `npx dyrected init` again.");
}

async function chooseProject(options: ConnectOptions, token: string): Promise<Project> {
  const send = options.fetch ?? fetch;
  const list = await call(send, options.apiUrl, "/projects", { token });
  if (list.status !== 200) throw failure(list.data, list.status);
  const { projects, canCreate, organization } = list.data as {
    projects: Project[];
    canCreate: boolean;
    organization: string;
  };

  const create = async (name: string) => {
    const made = await call(send, options.apiUrl, "/projects", {
      token,
      body: { name, techStack: TECH_STACK[options.framework] },
    });
    if (made.status !== 201) throw failure(made.data, made.status);
    console.log(chalk.green(`✔  Project "${name}" created`));
    return made.data.project as Project;
  };

  if (options.projectId) {
    const found = projects.find((project) => project.id === options.projectId);
    if (!found) {
      throw new SignInError(
        `No project ${options.projectId} that you can deploy to in ${organization}. Check --project, or ask an owner, admin or developer.`,
      );
    }
    return found;
  }
  if (options.createName) return create(options.createName);

  if (!projects.length && !canCreate) {
    throw new SignInError(`You have no project you can deploy to in ${organization}. Ask an owner or admin to add you.`);
  }
  const NEW = "";
  const { id } = projects.length
    ? await prompts({
        type: "select",
        name: "id",
        message: `Which project in ${organization}?`,
        choices: [
          ...projects.map((project) => ({ title: `${project.name} (${project.id})`, value: project.id })),
          ...(canCreate ? [{ title: "Create a new project", value: NEW }] : []),
        ],
      })
    : { id: NEW };
  if (id === undefined) throw new SignInError("No project chosen. Run `npx dyrected init` again, or pass --project <id>.");
  if (id !== NEW) return projects.find((project) => project.id === id)!;
  const { name } = await prompts({
    type: "text",
    name: "name",
    message: "Name the new project",
    initial: path.basename(options.cwd),
  });
  if (!name?.trim()) throw new SignInError('No project name given. Run `npx dyrected init` again, or pass --create-project "Name".');
  return create(name.trim());
}

const git = (cwd: string, args: string[]) => {
  try {
    execFileSync("git", args, { cwd, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

/** Makes sure git will not pick the file up. Throws, having written no secret, when it cannot. */
export async function ensureIgnored(cwd: string, file: string) {
  const inRepository = git(cwd, ["rev-parse", "--is-inside-work-tree"]);
  if (inRepository && git(cwd, ["ls-files", "--error-unmatch", file])) {
    throw new SignInError(
      `${file} is committed to git, so a secret key cannot go in it. Run \`git rm --cached ${file}\`, then run init again.`,
    );
  }
  if (inRepository && git(cwd, ["check-ignore", "-q", file])) return;

  const gitignore = path.join(cwd, ".gitignore");
  const current = (await fs.pathExists(gitignore)) ? await fs.readFile(gitignore, "utf8") : "";
  if (!current.split(/\r?\n/).includes(file)) {
    const separator = current && !current.endsWith("\n") ? "\n" : "";
    await fs.writeFile(gitignore, `${current}${separator}${file}\n`);
  }
  if (inRepository && !git(cwd, ["check-ignore", "-q", file])) {
    throw new SignInError(`git still would not ignore ${file}. Remove the rule in .gitignore that keeps it, then run init again.`);
  }
}

const SET = (name: string) => new RegExp(`^(?:export )?${name}=.*$`, "gm");

/** Replaces the variables that are there and appends the rest. */
export function mergeEnv(current: string, values: Array<[string, string]>) {
  let next = current;
  const missing: string[] = [];
  for (const [name, value] of values) {
    if (SET(name).test(next)) next = next.replace(SET(name), () => `${name}=${value}`);
    else missing.push(`${name}=${value}`);
  }
  if (!missing.length) return next;
  const separator = !next ? "" : next.endsWith("\n") ? "\n" : "\n\n";
  return `${next}${separator}# Dyrected Cloud. Never commit this file.\n${missing.join("\n")}\n`;
}

// Only spaces on the same line: `\s` would read the next line as the value of an empty one.
const hasValue = (contents: string, name: string) =>
  new RegExp(`^(?:export )?${name}=[ \\t]*["']?[^\\s"'#]`, "m").test(contents);

const read = async (file: string) => ((await fs.pathExists(file)) ? fs.readFile(file, "utf8") : "");

/**
 * Signs in, connects a project and writes its values. Returns the file written, or `null` when the person did not
 * finish; the reason has been printed and nothing was written to the env file.
 */
export async function connectCloudProject(options: ConnectOptions): Promise<string | null> {
  const file = envFileFor(options.framework);
  const filePath = path.join(options.cwd, file);
  try {
    // Checked before anyone is asked to sign in: a file we must not write to ends it here.
    await ensureIgnored(options.cwd, file);
    const current = await read(filePath);
    // `.env.local` wins over `.env`, so values there would be replaced in effect too.
    let holder: string | undefined;
    for (const name of new Set([file, ".env"])) {
      const contents = await read(path.join(options.cwd, name));
      if (hasValue(contents, "DYRECTED_PROJECT_ID") || hasValue(contents, "DYRECTED_SECRET_KEY")) holder ??= name;
    }
    if (!options.overwrite && holder) {
      if (!options.interactive) {
        throw new SignInError(`${holder} already has Dyrected values. Pass --overwrite to replace them.`);
      }
      const { replace } = await prompts({
        type: "confirm",
        name: "replace",
        message: `${holder} already has Dyrected values. Replace them?`,
        initial: false,
      });
      if (!replace) throw new SignInError(`Kept the values in ${holder}. Run init with --skip-signin to leave them.`);
    }

    const token = await approve(options);
    const project = await chooseProject(options, token);
    let made: { status: number; data: any };
    try {
      made = await call(options.fetch ?? fetch, options.apiUrl, `/projects/${encodeURIComponent(project.id)}/keys`, {
        token,
        body: {},
      });
      if (made.status !== 201) throw failure(made.data, made.status);
    } catch (error) {
      if (!(error instanceof SignInError)) throw error;
      // The project is there either way, so running again must not create a second one.
      throw new SignInError(`${error.message}\n   To connect this project, run \`npx dyrected init --project ${project.id}\`.`);
    }

    const values: Array<[string, string]> = [
      ["DYRECTED_URL", options.apiUrl],
      ["DYRECTED_PROJECT_ID", project.id],
      ["DYRECTED_API_KEY", project.publishableKey],
      ["DYRECTED_SECRET_KEY", made.data.secretKey],
    ];
    // An old project's key can still change the schema, so it stays out of the browser. The public key is left
    // empty, which also clears one belonging to a project connected before.
    const prefix = PUBLIC_PREFIX[options.framework];
    const oldKey = project.publishableKey.startsWith("sk_");
    values.push(
      [`${prefix}DYRECTED_URL`, options.apiUrl],
      [`${prefix}DYRECTED_PROJECT_ID`, project.id],
      [`${prefix}DYRECTED_API_KEY`, oldKey ? "" : project.publishableKey],
    );
    await fs.writeFile(filePath, mergeEnv(current, values), { mode: 0o600 });
    console.log(chalk.green(`✔  ${file} written with your project's values (git-ignored, keys not shown)`));
    if (oldKey) {
      console.log(
        chalk.yellow(
          `⚠  This project's key is an old one that can change your content model, so ${prefix}DYRECTED_API_KEY is empty.\n   In the dashboard, open Build → API Keys, choose Rotate key, and put the new publishable key there.`,
        ),
      );
    }
    return file;
  } catch (error) {
    if (!(error instanceof SignInError)) throw error;
    console.log(chalk.yellow(`\n⚠  ${error.message}`));
    return null;
  }
}
