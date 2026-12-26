import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import prompts from "prompts";
import { execSync } from "node:child_process";
import { offerSkillInstall, SKILL_INSTALL_COMMAND } from "../skill-install.js";

vi.mock("prompts", () => ({ default: vi.fn() }));
vi.mock("node:child_process", () => ({ execSync: vi.fn() }));

let dir: string;
let output: string;
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "dyrected-skill-"));
  output = "";
  vi.spyOn(console, "log").mockImplementation((line) => {
    output += `${line}\n`;
  });
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.mocked(prompts).mockReset();
  vi.mocked(execSync).mockReset();
  await fs.remove(dir);
});

const offer = (options: { autoAccept?: boolean; interactive?: boolean } = {}) =>
  offerSkillInstall({ cwd: dir, home: dir, autoAccept: false, interactive: true, ...options });

describe("offerSkillInstall", () => {
  it.each([{ autoAccept: true }, { interactive: false }])(
    "only prints the command when nobody can answer (%o)",
    async (options) => {
      await offer(options);
      expect(output).toContain(SKILL_INSTALL_COMMAND);
      expect(prompts).not.toHaveBeenCalled();
      expect(execSync).not.toHaveBeenCalled();
    },
  );

  it("installs when the person says yes", async () => {
    vi.mocked(prompts).mockResolvedValue({ install: true });
    await offer();
    expect(execSync).toHaveBeenCalledWith(SKILL_INSTALL_COMMAND, { cwd: dir, stdio: "inherit" });
  });

  it("installs nothing when the person says no or cancels", async () => {
    vi.mocked(prompts).mockResolvedValue({});
    await offer();
    expect(execSync).not.toHaveBeenCalled();
    expect(output).toContain(SKILL_INSTALL_COMMAND);
  });

  it("does not fail init when the install fails", async () => {
    vi.mocked(prompts).mockResolvedValue({ install: true });
    vi.mocked(execSync).mockImplementation(() => {
      throw new Error("offline");
    });
    await expect(offer()).resolves.toBeUndefined();
    expect(output).toContain("not installed");
  });

  it("still offers when only the old single-file skill is there", async () => {
    await fs.outputFile(path.join(dir, ".claude/skills/dyrected/SKILL.md"), "x");
    await offer({ autoAccept: true });
    expect(output).toContain(SKILL_INSTALL_COMMAND);
  });

  it("says nothing when the skill is already there", async () => {
    await fs.outputFile(path.join(dir, ".claude/skills/dyrected/references/modeling.md"), "x");
    await offer();
    expect(output).toBe("");
    expect(prompts).not.toHaveBeenCalled();
  });
});
