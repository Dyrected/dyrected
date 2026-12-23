import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import { ensureCloudDeployScripts } from "../init.js";

let dir: string;
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "dyrected-init-"));
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(dir);
});

const scripts = async (initial: Record<string, string>) => {
  await fs.writeJson(path.join(dir, "package.json"), { scripts: initial });
  await ensureCloudDeployScripts(dir);
  await ensureCloudDeployScripts(dir);
  return (await fs.readJson(path.join(dir, "package.json"))).scripts;
};

describe("ensureCloudDeployScripts", () => {
  it("deploys after the build, keeping an existing postbuild, however often it runs", async () => {
    expect(await scripts({ postbuild: "echo done" })).toEqual({
      "dyrected:deploy": "dyrected deploy",
      postbuild: "echo done && dyrected deploy --skip-on-error",
    });
  });

  it("keeps the old script name when another script runs it, and never deploys twice", async () => {
    expect(
      await scripts({
        "dyrected:sync-schema": "node ./scripts/run-dyrected-sync.mjs",
        prebuild: "npm run dyrected:sync-schema",
        postbuild: "echo a && node scripts/run-dyrected-sync.mjs",
      }),
    ).toEqual({
      "dyrected:sync-schema": "dyrected deploy",
      "dyrected:deploy": "dyrected deploy",
      prebuild: "npm run dyrected:sync-schema",
      postbuild: "echo a && dyrected deploy --skip-on-error",
    });
  });

  it("ignores the built bundles, once", async () => {
    await fs.writeFile(path.join(dir, ".gitignore"), "node_modules");
    await scripts({});
    expect(await fs.readFile(path.join(dir, ".gitignore"), "utf8")).toBe("node_modules\n.dyrected/bundles/\n");
  });

  it("replaces the sync scripts an older init added", async () => {
    expect(
      await scripts({
        "dyrected:sync-schema": "node ./scripts/run-dyrected-sync.mjs",
        postbuild: "node ./scripts/run-dyrected-sync.mjs --skip-on-error --skip-types",
      }),
    ).toEqual({ "dyrected:deploy": "dyrected deploy", postbuild: "dyrected deploy --skip-on-error" });
  });
});
