import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import { buildThenDeploy, splitBuildArgs } from "../deploy.js";

let dir: string;
let messages: string[];
const deploy = vi.fn();
const originalEnv = { ...process.env };

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "dyrected-cmd-"));
  messages = [];
  for (const method of ["log", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void messages.push(args.join(" ")));
  }
  // Removed, not blanked: a variable that exists, even empty, is never filled from an env file.
  for (const name of ["DYRECTED_SECRET_KEY", "DYRECTED_API_KEY", "VERCEL_ENV", "NETLIFY", "CONTEXT"]) {
    delete process.env[name];
  }
  deploy.mockReset().mockResolvedValue({});
});
afterEach(async () => {
  vi.unstubAllEnvs();
  process.env = { ...originalEnv };
  vi.restoreAllMocks();
  await fs.remove(dir);
});

/** A build command that leaves a file behind, so the tests can tell it ran. */
const build = `node -e "require('fs').writeFileSync('built', '')"`;
const run = (options: Parameters<typeof buildThenDeploy>[0]) => buildThenDeploy(options, { cwd: dir, deploy });
const built = () => fs.pathExists(path.join(dir, "built"));

describe("deploy --cmd", () => {
  it("builds, then deploys", async () => {
    vi.stubEnv("DYRECTED_SECRET_KEY", "dy_sk_1");
    deploy.mockImplementation(async () => expect(await built()).toBe(true));

    expect(await run({ cmd: build })).toBe(0);
    expect(deploy).toHaveBeenCalledOnce();
  });

  it("deploys with a secret key from an env file, as on a developer's machine", async () => {
    await fs.writeFile(path.join(dir, ".env"), "DYRECTED_SECRET_KEY=dy_sk_from_file\n");

    expect(await run({ cmd: build })).toBe(0);
    expect(deploy).toHaveBeenCalledOnce();
  });

  it("returns the build's exit code and deploys nothing when the build fails", async () => {
    vi.stubEnv("DYRECTED_SECRET_KEY", "dy_sk_1");

    expect(await run({ cmd: `node -e "process.exit(3)"` })).toBe(3);
    expect(deploy).not.toHaveBeenCalled();
  });

  it.each([
    ["no key", undefined],
    ["only the publishable key", "sk_live_public"],
  ])("builds without deploying, and says why, with %s", async (_, apiKey) => {
    if (apiKey) vi.stubEnv("DYRECTED_API_KEY", apiKey);

    expect(await run({ cmd: build })).toBe(0);
    expect(await built()).toBe(true);
    expect(deploy).not.toHaveBeenCalled();
    expect(messages.join("\n")).toContain("DYRECTED_SECRET_KEY");
  });

  it("accepts a secret key held under the older variable name", async () => {
    vi.stubEnv("DYRECTED_API_KEY", "dy_sk_1");

    await run({ cmd: build });

    expect(deploy).toHaveBeenCalledOnce();
  });

  it("builds a preview without replacing the live project", async () => {
    vi.stubEnv("DYRECTED_SECRET_KEY", "dy_sk_1");
    vi.stubEnv("VERCEL_ENV", "preview");

    expect(await run({ cmd: build })).toBe(0);
    expect(await built()).toBe(true);
    expect(deploy).not.toHaveBeenCalled();
  });

  it("fails the build when the deploy fails, unless told to carry on", async () => {
    vi.stubEnv("DYRECTED_SECRET_KEY", "dy_sk_1");
    deploy.mockRejectedValue(new Error("Cloud refused the bundle"));

    expect(await run({ cmd: build })).toBe(1);
    expect(await run({ cmd: build, skipOnError: true })).toBe(0);
    expect(messages.join("\n")).toContain("Cloud refused the bundle");
  });
});

describe("splitBuildArgs", () => {
  const split = (...args: string[]) => splitBuildArgs(["node", "dyrected", ...args]);

  it("gives the build whatever follows the command, such as arguments to `npm run build`", () => {
    expect(split("deploy", "--skip-on-error", "--cmd", "vite build", "--mode", "staging", "-c", "x")).toEqual({
      argv: ["node", "dyrected", "deploy", "--skip-on-error", "--cmd", "vite build"],
      buildArgs: ["--mode", "staging", "-c", "x"],
    });
    expect(split("deploy", "--cmd=vite build", "--", "--debug").buildArgs).toEqual(["--debug"]);
  });

  it("leaves other command lines alone", () => {
    expect(split("deploy", "-c", "x").buildArgs).toEqual([]);
    expect(split("bundle", "--cmd", "a", "b").buildArgs).toEqual([]);
  });
});
