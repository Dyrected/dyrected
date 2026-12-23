import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Command } from "commander";

const mocks = vi.hoisted(() => ({
  deployProject: vi.fn(),
  reportDeployError: vi.fn(),
  runGenerateTypes: vi.fn(),
}));
vi.mock("../deploy.js", async (importOriginal) => ({
  skipPreviewBuild: (await importOriginal<typeof import("../deploy.js")>()).skipPreviewBuild,
  deployProject: mocks.deployProject,
  reportDeployError: mocks.reportDeployError,
}));
vi.mock("../../utils/type-generator.js", () => ({ runGenerateTypes: mocks.runGenerateTypes }));
vi.mock("../../utils/env.js", () => ({ loadCommandEnv: vi.fn() }));

import { registerSyncSchema } from "../sync-schema.js";

const run = (...args: string[]) => {
  const program = new Command();
  registerSyncSchema(program);
  return program.parseAsync(["sync:schema", ...args], { from: "user" });
};

describe("sync:schema (deprecated)", () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.deployProject.mockResolvedValue({ configPath: "src/dyrected.config.ts" });
    vi.stubEnv("DYRECTED_API_KEY", "sk_live_abc");
    vi.stubEnv("DYRECTED_PROJECT_ID", "proj_1");
    vi.stubEnv("DYRECTED_SITE_ID", "");
    // Independent of where the tests run.
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("NETLIFY", "");
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("says it is deprecated, deploys, then generates types", async () => {
    await run();

    expect(warn.mock.calls[0]![0]).toContain("dyrected deploy");
    expect(mocks.deployProject).toHaveBeenCalledOnce();
    expect(mocks.runGenerateTypes).toHaveBeenCalledWith(expect.objectContaining({ config: "src/dyrected.config.ts" }));
  });

  it("passes its flags to deploy and honours --skip-types", async () => {
    await run("--config", "./cms.config.ts", "--url", "https://cloud.test", "--skip-types");

    expect(mocks.deployProject).toHaveBeenCalledWith(
      expect.objectContaining({ config: "./cms.config.ts", url: "https://cloud.test" }),
    );
    expect(mocks.runGenerateTypes).not.toHaveBeenCalled();
  });

  it("skips quietly in a build with no Cloud credentials", async () => {
    vi.stubEnv("DYRECTED_API_KEY", "");
    await run();
    expect(mocks.deployProject).not.toHaveBeenCalled();
  });

  it("does not fail a build with --skip-on-error", async () => {
    mocks.deployProject.mockRejectedValueOnce(new Error("nope"));
    const exit = vi.spyOn(process, "exit").mockImplementation((() => {}) as never);

    await run("--skip-on-error");

    expect(exit).not.toHaveBeenCalled();
    expect(mocks.reportDeployError).not.toHaveBeenCalled();
  });

  it("fails otherwise", async () => {
    mocks.deployProject.mockRejectedValueOnce(new Error("nope"));
    const exit = vi.spyOn(process, "exit").mockImplementation((() => {}) as never);

    await run();

    expect(mocks.reportDeployError).toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(1);
  });
});
