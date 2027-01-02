import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import fs from "fs-extra";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectCloudProject, mergeEnv } from "../../utils/cloud-signin.js";

let cwd: string;
let printed: string[];

beforeEach(async () => {
  cwd = await fs.mkdtemp(path.join(os.tmpdir(), "dyrected-signin-"));
  printed = [];
  vi.spyOn(console, "log").mockImplementation((...args) => void printed.push(args.join(" ")));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(cwd);
});

const project = { id: "p1", name: "Site", publishableKey: "pk_live_public" };
const SECRET = "sk_live_secret_value";

/** A Cloud that answers each route in turn; `token` lists the answers to successive polls. */
function cloud({ token = [202, 200], projects = [project] } = {}) {
  const calls: string[] = [];
  const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const send = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const route = String(url).replace("https://cloud.test/cloud/cli", "");
    calls.push(`${init?.method} ${route}`);
    if (route === "/requests") {
      return answer(200, { deviceCode: "device-secret", code: "ABCD-2345", verificationUrl: "https://app.test/cli?code=ABCD-2345", expiresIn: 600, interval: 5 });
    }
    if (route === "/token") {
      const status = token.shift() ?? 410;
      return answer(status, status === 200 ? { token: "pass" } : { status: "pending", message: "The request was denied in the browser." });
    }
    if (route === "/projects" && init?.method === "GET") return answer(200, { organization: "Engines", canCreate: true, projects });
    if (route === "/projects") return answer(201, { project: { ...project, id: "p2" } });
    return answer(201, { secretKey: SECRET });
  });
  return { send: send as unknown as typeof fetch, calls };
}

const connect = (overrides: Partial<Parameters<typeof connectCloudProject>[0]> = {}) =>
  connectCloudProject({
    cwd,
    framework: "next",
    apiUrl: "https://cloud.test",
    projectId: "p1",
    interactive: false,
    overwrite: false,
    fetch: cloud().send,
    sleep: async () => {},
    openBrowser: () => {},
    ...overrides,
  });

const read = (file: string) => fs.readFile(path.join(cwd, file), "utf8");
const gitInit = () => execFileSync("git", ["init", "-q"], { cwd });

describe("connecting a Cloud project from init", () => {
  it("writes the values to a git-ignored file and prints no secret", async () => {
    gitInit();
    await expect(connect()).resolves.toBe(".env.local");
    const env = await read(".env.local");
    expect(env).toContain(`DYRECTED_SECRET_KEY=${SECRET}`);
    expect(env).toContain("NEXT_PUBLIC_DYRECTED_API_KEY=pk_live_public");
    expect(env).not.toMatch(/PUBLIC_DYRECTED_SECRET/);
    expect(await read(".gitignore")).toContain(".env.local");
    expect(printed.join("\n")).toContain("ABCD-2345");
    for (const secret of [SECRET, "device-secret", "pass\n"]) expect(printed.join("\n")).not.toContain(secret);
  });

  it("uses .env for Nuxt, which does not read .env.local", async () => {
    await expect(connect({ framework: "nuxt" })).resolves.toBe(".env");
    expect(await read(".env")).toContain("NUXT_PUBLIC_DYRECTED_PROJECT_ID=p1");
  });

  it("creates the named project", async () => {
    const api = cloud({ projects: [] });
    await connect({ projectId: undefined, createName: "New", fetch: api.send });
    expect(api.calls).toContain("POST /projects");
    expect(await read(".env.local")).toContain("DYRECTED_PROJECT_ID=p2");
  });

  it("keeps an old project's key out of the browser, clears the one before and says so", async () => {
    await fs.writeFile(path.join(cwd, ".env.local"), "NEXT_PUBLIC_DYRECTED_API_KEY=pk_live_previous\n");
    await connect({ fetch: cloud({ projects: [{ ...project, publishableKey: "sk_live_original" }] }).send });
    expect(await read(".env.local")).toMatch(/^NEXT_PUBLIC_DYRECTED_API_KEY=$/m);
    expect(printed.join("\n")).toContain("Rotate key");
  });

  it("treats empty placeholders as no values", async () => {
    await fs.writeFile(
      path.join(cwd, ".env.local"),
      "DYRECTED_PROJECT_ID=\n# For deploy\nDYRECTED_SECRET_KEY=\n\nNEXT_PUBLIC_DYRECTED_URL=x\n",
    );
    await expect(connect()).resolves.toBe(".env.local");
  });

  it("does not silently outrank values in .env", async () => {
    await fs.writeFile(path.join(cwd, ".env"), "DYRECTED_SECRET_KEY=sk_live_other\n");
    await expect(connect()).resolves.toBeNull();
    expect(printed.join("\n")).toContain(".env already has");
  });

  it("names the new project when its key cannot be made", async () => {
    const api = cloud({ projects: [] });
    const send = (async (url: string, init?: RequestInit) => {
      if (url.endsWith("/keys")) throw new Error("offline");
      return api.send(url, init);
    }) as typeof fetch;
    await expect(connect({ projectId: undefined, createName: "New", fetch: send })).resolves.toBeNull();
    expect(printed.join("\n")).toContain("init --project p2");
  });

  it("writes nothing when the person denies", async () => {
    await expect(connect({ fetch: cloud({ token: [403] }).send })).resolves.toBeNull();
    expect(await fs.pathExists(path.join(cwd, ".env.local"))).toBe(false);
    expect(printed.join("\n")).toContain("denied");
  });

  it("asks for nothing when the file is committed, since it cannot hold a secret", async () => {
    gitInit();
    await fs.writeFile(path.join(cwd, ".env.local"), "A=1\n");
    execFileSync("git", ["add", "-f", ".env.local"], { cwd });
    const api = cloud();
    await expect(connect({ fetch: api.send })).resolves.toBeNull();
    expect(api.calls).toEqual([]);
    expect(await read(".env.local")).toBe("A=1\n");
  });

  it("does not replace values without --overwrite when nobody can be asked", async () => {
    await fs.writeFile(path.join(cwd, ".env.local"), "DYRECTED_PROJECT_ID=old\n");
    const api = cloud();
    await expect(connect({ fetch: api.send })).resolves.toBeNull();
    expect(api.calls).toEqual([]);
    await expect(connect({ overwrite: true })).resolves.toBe(".env.local");
    expect(await read(".env.local")).toContain("DYRECTED_PROJECT_ID=p1");
    expect(await read(".env.local")).not.toContain("=old");
  });

  it("keeps unrelated lines and does not expand $ in a value", () => {
    expect(mergeEnv("OTHER=1\nDYRECTED_URL=\n", [["DYRECTED_URL", "a$&b"]])).toBe("OTHER=1\nDYRECTED_URL=a$&b\n");
  });
});
