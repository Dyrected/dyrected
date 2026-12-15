import { describe, expect, it } from "vitest";
import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import { writeVueFiles } from "../writers.js";

describe("writers", () => {
  it("writes Vue admin view with projectId and VITE_DYRECTED_PROJECT_ID fallback", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "dyrected-cli-writers-"));
    try {
      await fs.ensureDir(path.join(tmpDir, "src"));
      await writeVueFiles(tmpDir, "admin");

      const content = await fs.readFile(path.join(tmpDir, "src/views/AdminView.vue"), "utf-8");
      expect(content).toContain("projectId: dyrectedProjectId,");
      expect(content).toContain(
        "const dyrectedProjectId = import.meta.env.VITE_DYRECTED_PROJECT_ID || import.meta.env.VITE_DYRECTED_SITE_ID",
      );
      expect(content).not.toContain("siteId:");
    } finally {
      await fs.remove(tmpDir);
    }
  });
});
