import { describe, expect, it, vi } from "vitest";
import { getDeployStatus } from "../../utils/deploy-status.js";

vi.mock("../../utils/bundle/build-bundle.js", () => ({ buildBundle: async () => ({ manifest: { version: "local1" } }) }));

const target = { apiUrl: "https://cloud.example.com", apiKey: "dy_sk_x", siteId: "s1" };
const cloud = (deployments: unknown[]) => (async () => new Response(JSON.stringify({ deployments }))) as unknown as typeof fetch;
const status = (deployments: unknown[]) => getDeployStatus(target as any, { configPath: "dyrected.config.ts" }, cloud(deployments));

describe("getDeployStatus", () => {
  it("compares the local bundle with the live deployment, not the newest one", async () => {
    expect((await status([{ version: "local1", active: true }])).state).toBe("current");
    expect((await status([{ version: "local1" }, { version: "old", active: true }])).state).toBe("stale");
    expect((await status([])).state).toBe("never-deployed");
  });

  it("does not call a deployment stale when only its admin components are missing here", async () => {
    expect((await status([{ version: "other", active: true, hasComponents: true }])).state).toBe("unknown");
  });
});
