import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { applyPlugins } from "@dyrected/core";
import { checkAdminAuth, checkEmail, checkEnvFiles, checkLocalSecrets, checkModel, checkNavigation, checkSite } from "../../doctor/local-checks.js";
import { checkCloud, checkServerNavigation } from "../../doctor/remote-checks.js";
import { buildReport } from "../../doctor/report.js";

const base = (extra: Record<string, unknown> = {}) =>
  applyPlugins({ collections: [], globals: [], ...extra } as any);
/** Stand-ins with the same names as the real plugins, which the CLI does not depend on. */
const plugin = (name: string, pluginOptions: Record<string, unknown> = {}, secrets: string[] = []) => ({
  name,
  pluginApi: 1 as const,
  pluginOptions,
  permissions: { secrets },
  config: (config: any) => config,
});
const formBuilderPlugin = () => plugin("form-builder", {}, ["FORM_BUILDER_SECRET"]);
const notificationsPlugin = (options: Record<string, unknown>) => plugin("notifications", options);
const ids = (findings: Array<{ id: string }>) => findings.map((finding) => finding.id);

describe("secrets", () => {
  const config = base({ plugins: [formBuilderPlugin()] });

  it("names each missing secret and how to set it", async () => {
    const [finding] = await checkLocalSecrets(config, {});
    expect(finding).toMatchObject({ level: "warning", id: "secrets.local-missing" });
    expect(finding!.message).toContain("FORM_BUILDER_SECRET");
    expect(finding!.fix).toContain("FORM_BUILDER_SECRET=");
  });

  it("passes one that is set", async () => {
    expect(ids(await checkLocalSecrets(config, { FORM_BUILDER_SECRET: "x" }))).toEqual(["secrets.local"]);
  });
});

describe("email", () => {
  const rule = { name: "New order", collection: "orders", on: "create" as const, channel: "email" as const, to: "a@example.com", subject: "s", body: "b" };
  const orders = { slug: "orders", fields: [{ name: "total", type: "number" }] };

  it("warns when a rule sends email and nothing can", async () => {
    const config = base({ collections: [orders], plugins: [notificationsPlugin({ notify: [rule] })] });
    const findings = await checkEmail(config);
    expect(ids(findings)).toEqual(["email.not-connected"]);
    expect(findings[0]!.message).toContain("New order");
  });

  it("accepts a channel set in code or saved in the admin", async () => {
    const inCode = base({ collections: [orders], plugins: [notificationsPlugin({ notify: [rule], email: { from: "A <a@example.com>", apiKey: "k" } })] });
    expect(await checkEmail(inCode)).toEqual([]);

    const saved = base({ collections: [orders], plugins: [notificationsPlugin({ notify: [rule] })] });
    saved.db = { find: async ({ collection }: any) => ({ docs: collection === "notifications_channels" ? [{ channel: "email" }] : [] }) } as any;
    expect(await checkEmail(saved)).toEqual([]);
  });
});

describe("navigation", () => {
  it("warns about an entry for a collection that does not exist", () => {
    const findings = checkNavigation(base({ admin: { navigation: [{ collection: "ordres" }] } }));
    expect(findings[0]).toMatchObject({ id: "navigation.unknown-target", level: "warning" });
  });

  it("reports entries a server leaves out, and skips without a token", async () => {
    const config = base({ collections: [{ slug: "orders", fields: [] }], admin: { navigation: [{ collection: "orders" }] } });
    const options = { cwd: ".", configPath: "x" };
    expect((await checkServerNavigation(config, { ...options, env: {} })).skipped).toHaveLength(1);

    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ groups: [], ungrouped: [] })));
    expect((await checkServerNavigation(config, { ...options, env: { DYRECTED_URL: "http://localhost:3000", DYRECTED_TOKEN: "stale" }, fetchImpl: fetchImpl as any })).skipped).toHaveLength(1);

    const token = `x.${Buffer.from(JSON.stringify({ collection: "users" })).toString("base64url")}.y`;
    const signedIn = await checkServerNavigation(config, {
      ...options,
      env: { DYRECTED_URL: "http://localhost:3000", DYRECTED_TOKEN: token },
      fetchImpl: fetchImpl as any,
    });
    expect(signedIn.findings[0]).toMatchObject({ level: "info" });
    expect(signedIn.findings[0]!.message).toContain("orders");
  });
});

describe("content model", () => {
  const model = (fields: unknown[], extra: Record<string, unknown> = {}) =>
    ids(checkModel(base({ collections: [{ slug: "posts", access: { create: false, update: false, delete: false }, fields, ...extra }] })));

  it("suggests better fields without ever warning", () => {
    expect(model([{ name: "heroImage", type: "text" }])).toEqual(["model.image-as-url"]);
    expect(model([{ name: "ctaLabel", type: "text" }, { name: "ctaUrl", type: "url" }])).toEqual(["model.separate-link-label"]);
    expect(model([{ name: "links", type: "array", fields: [{ name: "label", type: "text" }, { name: "href", type: "url" }] }])).toEqual([
      "model.separate-link-label",
    ]);
    const findings = checkModel(base({ globals: [{ slug: "about", fields: [] }] }));
    expect(findings.map((finding) => finding.level)).toEqual(["advice", "advice"]);
    expect(buildReport(findings).ok).toBe(true);
  });

  it("names the writes that have no rule, and checks shared blocks", () => {
    const [access] = checkModel(base({ collections: [{ slug: "posts", access: { read: true, create: false }, fields: [] }] }));
    expect(access!.message).toContain("update, delete");
    expect(ids(checkModel(base({ blocks: [{ slug: "hero", fields: [{ name: "coverImage", type: "text" }] }] })))).toEqual([
      "model.image-as-url",
    ]);
    expect(model([{ name: "text", type: "text" }, { name: "website", type: "url" }])).toEqual([]);
  });

  it("leaves a heading, a single URL and a link with its own wording alone", () => {
    expect(model([{ name: "title", type: "text" }, { name: "website", type: "url" }, { name: "helpText", type: "text" }])).toEqual([]);
  });

  it("suggests defineIconField when an icon field uses plain text", () => {
    expect(model([{ name: "icon", type: "text" }])).toEqual(["model.icon-as-text"]);
    expect(model([{ name: "iconName", type: "text" }])).toEqual(["model.icon-as-text"]);
    expect(model([{ name: "icon", type: "icon" }])).toEqual([]);
  });

  it("suggests color, email, date, and url fields when plain text/textarea is used", () => {
    expect(model([{ name: "accent", type: "textarea" }])).toEqual(["model.color-as-text"]);
    expect(model([{ name: "color", type: "text" }])).toEqual(["model.color-as-text"]);
    expect(model([{ name: "accent", type: "color" }])).toEqual([]);
    expect(model([{ name: "contactEmail", type: "text" }])).toEqual(["model.email-as-text"]);
    expect(model([{ name: "email", type: "email" }])).toEqual([]);
    expect(model([{ name: "publishedAt", type: "text" }])).toEqual(["model.date-as-text"]);
    expect(model([{ name: "date", type: "date" }])).toEqual([]);
    expect(model([{ name: "url", type: "text" }])).toEqual(["model.url-as-text"]);
    expect(model([{ name: "website", type: "text" }])).toEqual(["model.url-as-text"]);
    expect(model([{ name: "website", type: "url" }])).toEqual([]);
  });

  it("checks global admin.previewUrl and rejects unsupported token previewMode", () => {
    const warn = checkModel(base({ globals: [{ slug: "site-nav", access: { update: false }, admin: { previewUrl: "/", previewMode: "token" }, fields: [] }] }));
    expect(warn.find((f) => f.id === "model.global-preview-token")?.level).toBe("warning");
    const abs = checkModel(base({ globals: [{ slug: "site-nav", access: { update: false }, admin: { previewUrl: "https://example.com" }, fields: [] }] }));
    expect(abs.find((f) => f.id === "model.global-preview-absolute-url")?.level).toBe("advice");
    const ok = checkModel(base({ globals: [{ slug: "site-nav", access: { update: false }, admin: { previewUrl: "/", previewMode: "postMessage" }, fields: [] }] }));
    expect(ok).toEqual([]);
  });
});

describe("Cloud", () => {
  it("says nothing for a self-hosted app", async () => {
    expect(await checkCloud(base(), { cwd: ".", configPath: "x", env: {} })).toEqual({ findings: [], skipped: [] });
  });
});

describe("external admin auth", () => {
  const external = (provisioningMode: string) => base({ adminAuth: { mode: "external", provisioningMode, providers: [] } });

  it("says how to make the first admin when only existing admins can sign in", () => {
    expect(checkAdminAuth(external("preprovisioned_only"), {})[0]).toMatchObject({ id: "auth.external-first-admin", level: "advice" });
  });

  it("says the same when every provider turns just-in-time sign-up off", () => {
    const providers = (...flags: Array<boolean | undefined>) =>
      base({ adminAuth: { mode: "external", providers: flags.map((allowJitProvisioning, i) => ({ id: `p${i}`, allowJitProvisioning })) } });

    expect(checkAdminAuth(providers(false, false), {})).toHaveLength(1);
    expect(checkAdminAuth(providers(false, undefined), {})).toEqual([]);
  });

  it("stays quiet with a setup token, or when sign-in creates admins itself", () => {
    expect(checkAdminAuth(external("preprovisioned_only"), { DYRECTED_SETUP_TOKEN: "t" })).toEqual([]);
    expect(checkAdminAuth(external("jit_only"), {})).toEqual([]);
    expect(checkAdminAuth(base(), {})).toEqual([]);
  });
});

describe("site settings", () => {
  const check = (admin: Record<string, unknown>, extra: Record<string, unknown> = {}, env: Record<string, string> = {}) =>
    ids(checkSite(base({ admin, ...extra }), env));

  it("asks for siteUrl when content has a preview URL or the edit bar is on", () => {
    const preview = { collections: [{ slug: "pages", fields: [], admin: { previewUrl: "/" } }] };
    expect(check({}, preview)).toEqual(["site.preview-without-site-url"]);
    expect(check({ editBar: { enabled: true } })).toEqual(["site.edit-bar-without-site-url"]);
    expect(check({ siteUrl: "https://shop.test" }, preview)).toEqual([]);
    expect(check({})).toEqual([]);
  });

  it("warns when a Cloud project does not say where its admin is", () => {
    const admin = { siteUrl: "https://shop.test", editBar: { enabled: true } };
    const cloud = { DYRECTED_PROJECT_ID: "p1" };
    expect(check(admin, {}, cloud)).toEqual(["site.edit-bar-without-admin-url"]);
    expect(check(admin, {}, { ...cloud, NEXT_PUBLIC_DYRECTED_ADMIN_URL: "https://p1.dyrected.app/admin" })).toEqual([]);
  });

  it("checks the Ask my developer channel", () => {
    expect(check({ askDeveloper: { whatsapp: "+234 801 234 5678" } })).toEqual([]);
    expect(check({ askDeveloper: { whatsapp: "08012345678" } })).toEqual(["site.ask-developer-number"]);
    expect(check({ askDeveloper: { email: "dev@example.com" } })).toEqual([]);
    expect(check({ askDeveloper: { email: "dev" } })).toEqual(["site.ask-developer-email"]);
    expect(check({ askDeveloper: {} })).toEqual(["site.ask-developer-empty"]);
  });
});

describe("env files", () => {
  const project = (files: Record<string, string>) => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "dyrected-doctor-"));
    for (const [name, contents] of Object.entries(files)) fs.writeFileSync(path.join(cwd, name), contents);
    return cwd;
  };

  it("warns about a committed secret key and a public one, without printing either", () => {
    const cwd = project({ ".env": "DYRECTED_SECRET_KEY=sk_live_abc\nVITE_DYRECTED_API_KEY=sk_live_abc\n" });
    execFileSync("git", ["init", "-q"], { cwd });
    execFileSync("git", ["add", ".env"], { cwd });
    const findings = checkEnvFiles(cwd);
    expect(ids(findings)).toEqual(["env.secret-committed", "env.secret-public"]);
    expect(JSON.stringify(findings)).not.toContain("sk_live_abc");
  });

  it("is quiet for an ignored file and empty placeholders", () => {
    expect(checkEnvFiles(project({ ".env.local": "DYRECTED_SECRET_KEY=sk_live_abc\n", ".env": "DYRECTED_SECRET_KEY=\n" }))).toEqual([]);
  });
});
