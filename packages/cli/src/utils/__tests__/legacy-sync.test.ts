import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import { findLegacySyncScripts, legacySyncWarning } from "../legacy-sync.js";

let dir: string;
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "dyrected-legacy-sync-"));
});
afterEach(async () => {
  await fs.remove(dir);
});

const writeScripts = (scripts: Record<string, string>) => fs.writeJson(path.join(dir, "package.json"), { scripts });

describe("findLegacySyncScripts", () => {
  it("finds the scripts that earlier versions of init wrote", async () => {
    await writeScripts({
      "dyrected:sync-schema": "node ./scripts/run-dyrected-sync.mjs",
      postbuild: "next-sitemap && node ./scripts/run-dyrected-sync.mjs --skip-on-error --skip-types",
    });
    expect(await findLegacySyncScripts(dir)).toEqual(["dyrected:sync-schema", "postbuild"]);
  });

  it("finds a hand-written sync:schema call", async () => {
    await writeScripts({ release: "npx dyrected sync:schema" });
    expect(await findLegacySyncScripts(dir)).toEqual(["release"]);
  });

  it("ignores other scripts", async () => {
    await writeScripts({ build: "next build", "dyrected:generate-types": "dyrected generate:types", postbuild: "dyrected deploy" });
    expect(await findLegacySyncScripts(dir)).toEqual([]);
  });

  it("returns nothing when there is no package.json", async () => {
    expect(await findLegacySyncScripts(dir)).toEqual([]);
  });

  it("names the scripts in the warning", () => {
    expect(legacySyncWarning(["postbuild"])).toContain("old schema sync: postbuild.");
  });
});
