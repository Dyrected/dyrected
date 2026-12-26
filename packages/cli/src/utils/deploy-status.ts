import fs from "fs-extra";
import os from "os";
import path from "path";
import { buildBundle } from "./bundle/build-bundle.js";
import { cloudRequest, type CloudTarget } from "./cloud-client.js";

export interface Deployment {
  version: string;
  createdAt?: string;
  active?: boolean;
  hasComponents?: boolean;
}

export type DeployStatus =
  | { state: "current"; local: string; active: Deployment }
  | { state: "stale"; local: string; active: Deployment }
  | { state: "never-deployed"; local: string }
  /** The live code has admin components, and this check does not know their entry file. */
  | { state: "unknown"; local: string; active: Deployment };

/**
 * Whether a Cloud project is running the config on this machine. It builds the bundle `dyrected deploy`
 * would upload and compares its version with the live one. Nothing is uploaded.
 */
export async function getDeployStatus(
  target: CloudTarget,
  options: { configPath: string; components?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<DeployStatus> {
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), "dyrected-check-"));
  try {
    const { manifest } = await buildBundle({ configPath: options.configPath, outDir, componentsEntry: options.components });
    const { deployments } = await cloudRequest<{ deployments: Deployment[] }>(target, "/deployments", {}, fetchImpl);
    const active = deployments.find((deployment) => deployment.active);
    const local = manifest.version;
    if (!active) return { state: "never-deployed", local };
    if (active.version === local) return { state: "current", local, active };
    return { state: active.hasComponents && !manifest.components ? "unknown" : "stale", local, active };
  } finally {
    await fs.remove(outDir);
  }
}

/** One sentence for a status, shared by `doctor` and `deploy --check`. */
export function describeDeployStatus(status: DeployStatus): string {
  const since = "active" in status && status.active.createdAt ? `, deployed ${status.active.createdAt.slice(0, 10)}` : "";
  switch (status.state) {
    case "current":
      return `Cloud is running this config (version ${status.local}${since}).`;
    case "stale":
      return `Cloud is running version ${status.active.version}${since}, which differs from your local config (${status.local}).`;
    case "never-deployed":
      return "This project has no deployment yet, so Cloud is not running your code.";
    case "unknown":
      return `Cloud's live code (${status.active.version}${since}) includes admin components that this check did not build. Pass --components with the same file you deploy.`;
  }
}
