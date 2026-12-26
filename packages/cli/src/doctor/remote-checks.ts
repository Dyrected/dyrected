/** Checks that ask a running server or Dyrected Cloud. Each one is skipped, with a reason, when it cannot ask. */
import type { DyrectedConfig } from "@dyrected/core";
import { cloudRequest, resolveCloudTarget, type CloudTarget } from "../utils/cloud-client.js";
import { describeDeployStatus, getDeployStatus } from "../utils/deploy-status.js";
import { declaredSecrets, navigationSlugs } from "./local-checks.js";
import type { DoctorFinding, DoctorSkipped } from "./report.js";

export interface RemoteOptions {
  cwd: string;
  configPath: string;
  components?: string;
  url?: string;
  /** The env file the run was given, so Cloud checks do not load other ones on top of it. */
  envPath?: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}

export interface CheckResult {
  findings: DoctorFinding[];
  skipped: DoctorSkipped[];
}

const reasonFor = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function checkCloudSecrets(config: DyrectedConfig, target: CloudTarget, fetchImpl: typeof fetch): Promise<DoctorFinding[]> {
  const needed = declaredSecrets(config);
  if (needed.size === 0) return [];
  const { secrets } = await cloudRequest<{ secrets: Array<{ name: string }> }>(target, "/secrets", {}, fetchImpl);
  const set = new Set(secrets.map((secret) => secret.name));
  return [...needed.keys()].map((name) =>
    set.has(name)
      ? { id: "secrets.cloud", level: "pass", area: "secrets", message: `${name} is set on Cloud.` }
      : {
          id: "secrets.cloud-missing",
          level: "warning",
          area: "secrets",
          message: `${name} is not set on Cloud, so the live site cannot use it.`,
          fix: `npx dyrected secrets set ${name} --stdin`,
        },
  );
}

async function checkDeployed(target: CloudTarget, options: RemoteOptions): Promise<DoctorFinding> {
  const status = await getDeployStatus(target, options, options.fetchImpl);
  const message = describeDeployStatus(status);
  if (status.state === "current") return { id: "deploy.current", level: "pass", area: "deploy", message };
  if (status.state === "unknown") return { id: "deploy.unknown", level: "info", area: "deploy", message };
  // Not a warning: a pipeline that runs doctor before it deploys is behind on purpose. `deploy --check` is the gate.
  return { id: `deploy.${status.state}`, level: "info", area: "deploy", message, fix: "npx dyrected deploy" };
}

export async function checkCloud(config: DyrectedConfig, options: RemoteOptions): Promise<CheckResult> {
  const env = options.env ?? process.env;
  const skipped: DoctorSkipped[] = [];
  const findings: DoctorFinding[] = [];
  // A self-hosted app has no Cloud project, so say nothing about it unless one is half set up.
  if (!env.DYRECTED_SECRET_KEY && !env.DYRECTED_PROJECT_ID && !env.DYRECTED_SITE_ID) return { findings, skipped };

  let target: CloudTarget;
  try {
    target = await resolveCloudTarget({ url: options.url, envPath: options.envPath }, options.cwd);
  } catch (error) {
    return { findings, skipped: [{ id: "cloud", reason: reasonFor(error) }] };
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    findings.push(...(await checkCloudSecrets(config, target, fetchImpl)));
  } catch (error) {
    skipped.push({ id: "secrets.cloud", reason: reasonFor(error) });
  }
  try {
    findings.push(await checkDeployed(target, options));
  } catch (error) {
    skipped.push({ id: "deploy", reason: reasonFor(error) });
  }
  return { findings, skipped };
}

/** The auth collection a sign-in token belongs to. */
function tokenCollection(token: string): string | undefined {
  try {
    return (JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { collection?: string }).collection;
  } catch {
    return undefined;
  }
}

/** What a Cloud project's API needs to know which project is asking. A self-hosted server gets none of it. */
function projectHeaders(env: NodeJS.ProcessEnv): Record<string, string> {
  const project = env.DYRECTED_PROJECT_ID || env.DYRECTED_SITE_ID;
  if (!project) return {};
  const key = env.DYRECTED_API_KEY || env.NEXT_PUBLIC_DYRECTED_API_KEY || env.NUXT_PUBLIC_DYRECTED_API_KEY || env.VITE_DYRECTED_API_KEY;
  return { "x-project-id": project, "x-site-id": project, ...(key ? { "x-api-key": key } : {}) };
}

/** Compares the menu in the config with the one a server gives the signed-in account. */
export async function checkServerNavigation(config: DyrectedConfig, options: RemoteOptions): Promise<CheckResult> {
  const env = options.env ?? process.env;
  const skip = (reason: string): CheckResult => ({ findings: [], skipped: [{ id: "navigation.server", reason }] });
  if (!config.admin?.navigation?.length) return { findings: [], skipped: [] };
  const url = options.url || env.DYRECTED_URL || env.NEXT_PUBLIC_DYRECTED_URL || env.NUXT_PUBLIC_DYRECTED_URL || env.VITE_DYRECTED_URL;
  const token = env.DYRECTED_TOKEN;
  if (!url || !token) return skip("To compare the menu with a running server, set DYRECTED_URL and DYRECTED_TOKEN (an admin's sign-in token).");

  const fetchImpl = options.fetchImpl ?? fetch;
  const api = `${url.replace(/\/$/, "")}/api`;
  const headers = { ...projectHeaders(env), authorization: `Bearer ${token}` };
  try {
    // The menu route answers a bad token with an anonymous menu, so make sure the server accepts it first.
    const collection = tokenCollection(token);
    const me = collection ? await fetchImpl(`${api}/collections/${encodeURIComponent(collection)}/me`, { headers }) : undefined;
    if (!me?.ok) return skip(`${url} did not accept DYRECTED_TOKEN. Sign in again and set a new one, and check DYRECTED_URL.`);

    const response = await fetchImpl(`${api}/admin/navigation`, { headers });
    if (!response.ok) return skip(`${url} answered ${response.status}. Check DYRECTED_URL and DYRECTED_TOKEN.`);
    const tree = (await response.json()) as { groups?: Array<{ items: Array<{ slug: string }> }>; ungrouped?: Array<{ slug: string }> };
    const served = new Set([...(tree.groups ?? []).flatMap((group) => group.items), ...(tree.ungrouped ?? [])].map((item) => item.slug));
    const missing = navigationSlugs(config).filter((slug) => !served.has(slug));
    return {
      skipped: [],
      findings: [
        missing.length === 0
          ? { id: "navigation.server", level: "pass", area: "navigation", message: `${url} returns every menu entry in your config.` }
          : {
              id: "navigation.server-missing",
              // Access rules and role menus hide entries on purpose, so this is a prompt to look, not a failure.
              level: "info",
              area: "navigation",
              message: `${url} does not show this account these menu entries: ${missing.join(", ")}.`,
              fix: "If they should show, deploy or restart the server with this config, then check their access rules and the account's role menu.",
            },
      ],
    };
  } catch (error) {
    return skip(reasonFor(error));
  }
}
