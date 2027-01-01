import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ensureCloudDeployScripts, ensureRulesPointer } from "../init.js";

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
  it("wraps the build command, however often it runs", async () => {
    expect(await scripts({ build: "next build" })).toEqual({
      "dyrected:deploy": "dyrected deploy",
      build: 'dyrected deploy --cmd "next build"',
    });
  });

  it("replaces an older postbuild hook, keeping the user's other steps", async () => {
    expect(
      await scripts({ build: "nuxt build", postbuild: "echo done && dyrected deploy --skip-on-error" }),
    ).toEqual({
      "dyrected:deploy": "dyrected deploy",
      build: 'dyrected deploy --cmd "nuxt build"',
      postbuild: "echo done",
    });
  });

  it("keeps a build that already deploys as it is", async () => {
    expect((await scripts({ build: "next build && dyrected deploy" })).build).toBe("next build && dyrected deploy");
  });

  it.skipIf(process.platform === "win32")("passes a build command with quotes and variables through unchanged", async () => {
    const original = `echo "a b" 'c' $HOME \\ \`echo d\``;
    const { build } = await scripts({ build: original });
    const quoted = build.slice("dyrected deploy --cmd ".length);

    expect(execFileSync("sh", ["-c", `printf %s ${quoted}`]).toString()).toBe(original);
  });

  it("leaves a project without a build script without one", async () => {
    expect(await scripts({ dev: "vite" })).toEqual({ dev: "vite", "dyrected:deploy": "dyrected deploy" });
  });

  it("removes the old sync from build hooks, so nothing deploys twice", async () => {
    expect(
      await scripts({
        "dyrected:sync-schema": "node ./scripts/run-dyrected-sync.mjs",
        prebuild: "npm run dyrected:sync-schema",
        build: "pnpm dyrected:sync-schema && next build",
        postbuild: "echo a && npm run -s dyrected:sync-schema || true",
      }),
    ).toEqual({
      "dyrected:deploy": "dyrected deploy",
      build: 'dyrected deploy --cmd "next build"',
      postbuild: "echo a",
    });
  });

  it.each(["npx dyrected deploy --skip-on-error", "pnpm exec dyrected deploy || true"])(
    "removes the hand-written postbuild step %s",
    async (postbuild) => {
      expect(await scripts({ build: "next build", postbuild })).toEqual({
        "dyrected:deploy": "dyrected deploy",
        build: 'dyrected deploy --cmd "next build"',
      });
    },
  );

  it.each(["dyrected deploy -c cms/config.ts", "cd cms && dyrected deploy", "npm run cms:deploy"])(
    "leaves a postbuild it cannot move safely: %s",
    async (postbuild) => {
      const initial = { "cms:deploy": "dyrected deploy", build: "next build", postbuild };
      expect(await scripts(initial)).toMatchObject({ build: "next build", postbuild });
    },
  );

  it("keeps a sync:schema script of the user's own", async () => {
    const result = await scripts({ "sync:schema": "drizzle-kit push", build: "npm run sync:schema && next build" });
    expect(result.build).toBe('dyrected deploy --cmd "npm run sync:schema && next build"');
  });

  it("leaves the build alone when it cannot take a deploy out of postbuild", async () => {
    const postbuild = "test -n \"$CI\" || dyrected deploy";
    expect(await scripts({ build: "next build", postbuild })).toMatchObject({ build: "next build", postbuild });
  });

  it("keeps the old script name while another script runs it", async () => {
    expect(await scripts({ build: "next build", release: "npm run dyrected:sync-schema" })).toMatchObject({
      "dyrected:sync-schema": "dyrected deploy",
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
        build: "next build",
        postbuild: "node ./scripts/run-dyrected-sync.mjs --skip-on-error --skip-types",
      }),
    ).toEqual({ "dyrected:deploy": "dyrected deploy", build: 'dyrected deploy --cmd "next build"' });
  });
});

describe("ensureRulesPointer", () => {
  it("adds the pointer to an instruction file that lacks it, once", async () => {
    const file = path.join(dir, "AGENTS.md");
    await fs.writeFile(file, "# My rules");
    await ensureRulesPointer(file, "unused");
    await ensureRulesPointer(file, "unused");

    const text = await fs.readFile(file, "utf8");
    expect(text.startsWith("# My rules\n\n")).toBe(true);
    expect(text.match(/ai-rules\.md/g)).toHaveLength(1);
  });
});
