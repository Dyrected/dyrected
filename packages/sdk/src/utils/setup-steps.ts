/**
 * The one setup path, shared by the admin's setup page and any site or dashboard that walks someone through it.
 * The docs describe the same four steps in the same words (`guides/ai-and-coding-agents`).
 */
export type SetupStepId = "install" | "model" | "check" | "handoff";

/** Who does the modelling: a coding agent that can load the skill, or the developer. */
export type SetupModelPath = "agent" | "manual";

export interface SetupStep {
  id: SetupStepId;
  title: string;
  body: string;
  /** A command, task or file to copy. */
  code?: string;
}

export interface SetupStepsOptions {
  backend: "cloud" | "self-hosted";
  path?: SetupModelPath;
  /** A framework or project type as stored on a project: "nextjs", "nuxt", "react" or "vue". */
  framework?: string;
  projectId?: string;
  /** The publishable key. Never pass a secret key: the result is shown on screen. */
  apiKey?: string;
  /** The Cloud API address. A trailing `/projects/<id>` is removed. */
  apiUrl?: string;
}

const INIT_FRAMEWORKS: Record<string, string> = { next: "next", nextjs: "next", nuxt: "nuxt", nuxtjs: "nuxt", react: "react", vue: "vue" };
const PUBLIC_PREFIXES: Record<string, string> = { next: "NEXT_PUBLIC_", nuxt: "NUXT_PUBLIC_", react: "VITE_", vue: "VITE_" };

/** The `.env` lines for a Cloud project, under the names the CLI, the SDK and the docs use. */
export function setupEnv({ framework, projectId, apiKey, apiUrl }: Omit<SetupStepsOptions, "backend" | "path">): string | null {
  if (!projectId || !apiKey || !apiUrl) return null;
  const values = [
    ["DYRECTED_URL", apiUrl.replace(/\/+$/, "").replace(/\/projects\/[^/]+$/, "")],
    ["DYRECTED_PROJECT_ID", projectId],
    ["DYRECTED_API_KEY", apiKey],
  ];
  const prefix = PUBLIC_PREFIXES[INIT_FRAMEWORKS[framework?.toLowerCase() ?? ""] ?? ""];
  return [...values, ...(prefix ? values.map(([name, value]) => [prefix + name, value]) : [])]
    .map(([name, value]) => `${name}=${value}`)
    .join("\n");
}

const AGENT_TASK = `Install the Dyrected skill: npx skills add dyrected/agent-skills@dyrected
Then, using it, make the text and images on this site editable.
Keep the design as it is.
Show me the content list and wait for my approval before you build.`;

const MANUAL_EXAMPLE = `// dyrected.config.ts
globals: [
  defineGlobal({
    slug: "home",
    label: "Home page",
    access: { read: true },
    fields: [defineTextField({ name: "headline", label: "Headline" })],
    initialData: { headline: "The headline your page shows today" },
  }),
],`;

export function setupSteps(options: SetupStepsOptions): SetupStep[] {
  const cloud = options.backend === "cloud";
  const framework = INIT_FRAMEWORKS[options.framework?.toLowerCase() ?? ""];
  const env = cloud ? setupEnv(options) : null;
  const init = `npx dyrected init --backend ${options.backend}${framework ? ` --framework ${framework}` : ""}`;

  const model: SetupStep =
    options.path === "manual"
      ? {
          id: "model",
          title: "Make one thing editable",
          body:
            "Add a field for something on your page, then read it where the page used to hard-code it." +
            (cloud ? " Publish the change with npx dyrected deploy." : " Restart your dev server."),
          code: MANUAL_EXAMPLE,
        }
      : {
          id: "model",
          title: "Ask your agent to make the site editable",
          body: "Paste this task into the coding agent that can edit your project.",
          code: AGENT_TASK,
        };

  return [
    {
      id: "install",
      title: "Install Dyrected in your project",
      body: env
        ? "Run this in your project's folder, then put these lines in .env and in your host's variables."
        : "Run this in your project's folder.",
      code: env ? `${init}\n\n# .env\n${env}` : init,
    },
    model,
    {
      id: "check",
      title: "Check that it worked",
      body: "This confirms your content model arrived and content can be read.",
      code: cloud ? "npx dyrected doctor\nnpx dyrected deploy --check" : "npx dyrected doctor",
    },
    {
      id: "handoff",
      title: "Hand over to your editor",
      body: "Change one thing here, check that your site shows it, then invite the person who will edit.",
    },
  ];
}
