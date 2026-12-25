import { describe, it, expect, beforeEach } from "vitest";
import { createDyrectedApp } from "../app.js";
import { defineConfig, NAVIGATION_POLICY_KEY } from "../index.js";
import { InMemoryAdapter } from "./mocks.js";
import { signCollectionToken } from "../auth/token.js";
import type { DyrectedConfig } from "../types/index.js";

/** Navigation and view actions for a schema loaded per request (`onSchemaFetch`), as on a multi-project host. */
describe("navigation on a per-project schema", () => {
  process.env.DYRECTED_JWT_SECRET = "my-test-secret-that-is-at-least-32-chars-long";

  type ProjectSchema = Awaited<ReturnType<NonNullable<DyrectedConfig["onSchemaFetch"]>>>;

  const pluginPage = (slug: string, label: string) => ({
    slug,
    label,
    page: { slug, label, component: `${slug}.page` },
  });

  const users = {
    slug: "users",
    auth: true,
    fields: [
      { name: "email", type: "email" as const },
      { name: "roles", type: "json" as const },
    ],
  };

  const projects: Record<string, ProjectSchema> = {
    "project-a": {
      collections: [
        users,
        {
          slug: "leads",
          fields: [{ name: "status", type: "text" }],
          actions: [{ name: "archive-all", label: "Archive all", type: "header", handler: async () => ({ success: true }) }],
        },
      ],
      globals: [],
      accessPolicies: { salesOnly: ({ user }: any) => (user?.roles ?? []).includes("sales") },
      admin: {
        navigation: [
          pluginPage("notifications-center", "Notifications"),
          { ...pluginPage("pipeline", "Pipeline"), access: { policy: "salesOnly" } },
          {
            slug: "lead-desk",
            label: "Lead desk",
            collection: "leads",
            badge: { text: "new" },
            views: [
              {
                slug: "open",
                label: "Open",
                layout: "table",
                actions: [{ name: "close", label: "Close", mutation: { status: "closed" } }],
              },
            ],
          },
        ],
      },
    },
    "project-b": {
      collections: [users],
      globals: [],
      admin: { navigation: [pluginPage("form-builder-center", "Forms")] },
    },
  };

  let db: InMemoryAdapter;
  let app: Awaited<ReturnType<typeof createDyrectedApp>>;
  let admin: string;
  let memberOfA: string;

  const tokenFor = async (id: string, roles: string[], extra: Record<string, unknown> = {}) => {
    await db.create({ collection: "users", data: { id, email: `${id}@corp.com`, roles, ...extra } });
    return signCollectionToken({ sub: id, email: `${id}@corp.com`, collection: "users", roles });
  };

  const call = (path: string, { project, token, method = "GET", body }: { project: string; token?: string; method?: string; body?: unknown }) =>
    app.request(path, {
      method,
      headers: {
        "X-Project-Id": project,
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  const slugsOf = (tree: any): string[] =>
    [...tree.groups.flatMap((g: any) => g.items), ...tree.ungrouped].map((item: any) => item.slug);
  const navFor = async (project: string, token?: string, qs = "") =>
    (await call(`/api/admin/navigation${qs}`, { project, token })).json();

  beforeEach(async () => {
    db = new InMemoryAdapter();
    app = await createDyrectedApp(
      defineConfig({
        db,
        collections: [],
        globals: [],
        onSchemaFetch: async (projectId) => projects[projectId] ?? { collections: [], globals: [] },
      }),
    );
    admin = await tokenFor("admin", ["admin"]);
    memberOfA = await tokenFor("member", ["admin"], { allowedSites: ["project-a"] });
  });

  it("serves each project its own navigation and never another's", async () => {
    const a = slugsOf(await navFor("project-a", admin));
    const b = slugsOf(await navFor("project-b", admin));

    expect(a).toEqual(expect.arrayContaining(["notifications-center", "lead-desk"]));
    expect(a).not.toContain("form-builder-center");
    expect(b).toContain("form-builder-center");
    expect(b).not.toContain("notifications-center");
    expect(b).not.toContain("lead-desk");
  });

  it.each([
    ["GET", "/api/admin/navigation"],
    ["GET", "/api/admin/navigation/badges"],
    ["POST", "/api/admin/navigation/badges"],
    ["PUT", `/api/preferences/${NAVIGATION_POLICY_KEY}?scope=role&role=editor`],
    ["PUT", "/api/preferences/admin:navigation?scope=global"],
    ["DELETE", "/api/preferences/admin:navigation?scope=global"],
    ["POST", "/api/collections/leads/actions/archive-all"],
  ])("refuses %s %s for a project the user is not assigned to", async (method, path) => {
    const body = method === "GET" || method === "DELETE" ? undefined : { value: {} };
    const res = await call(path, { project: "project-b", token: memberOfA, method, body });
    expect(res.status).toBe(403);
  });

  it("applies the project's named access policies", async () => {
    const sales = await tokenFor("sales", ["sales"]);

    expect(slugsOf(await navFor("project-a", sales))).toContain("pipeline");
    expect(slugsOf(await navFor("project-a", admin))).not.toContain("pipeline");
  });

  it("lets an administrator of a project-declared collection view the menu as another role", async () => {
    const res = await call("/api/admin/navigation?asRole=sales", { project: "project-a", token: admin });

    expect(res.status).toBe(200);
    expect(slugsOf(await res.json())).toContain("pipeline");
  });

  it("keeps the project's items when saving a role menu policy and a shared layout", async () => {
    const policy = await call(`/api/preferences/${NAVIGATION_POLICY_KEY}?scope=role&role=editor`, {
      project: "project-a",
      token: admin,
      method: "PUT",
      body: {
        value: {
          enforced: true,
          allowed: ["notifications-center"],
          layout: { items: [{ slug: "notifications-center" }] },
        },
      },
    });
    expect(policy.status).toBe(200);
    expect((await policy.json() as any).value.layout.items).toEqual([{ slug: "notifications-center" }]);

    const editor = await tokenFor("editor", ["editor"]);
    expect(slugsOf(await navFor("project-a", editor))).toEqual(["notifications-center"]);

    const layout = await call("/api/preferences/admin:navigation?scope=global", {
      project: "project-a",
      token: admin,
      method: "PUT",
      body: { value: { items: [{ slug: "lead-desk" }] } },
    });
    expect((await layout.json() as any).value.items).toEqual([{ slug: "lead-desk" }]);
  });

  it("computes badges from the project's navigation", async () => {
    const a = (await (await call("/api/admin/navigation/badges", { project: "project-a", token: admin })).json()) as any;
    const b = (await (await call("/api/admin/navigation/badges", { project: "project-b", token: admin })).json()) as any;

    expect(a.badges["lead-desk"]).toEqual({ count: "new", variant: "default" });
    expect(b.badges["lead-desk"]).toBeUndefined();
  });

  it("runs view and collection actions on a project collection", async () => {
    const lead = await db.create({ collection: "leads", data: { id: "lead-1", status: "open" } });

    const viewAction = await call("/api/collections/leads/views/open/actions/close", {
      project: "project-a",
      token: admin,
      method: "POST",
      body: { id: lead.id },
    });
    expect(viewAction.status).toBe(200);
    expect(await db.findOne({ collection: "leads", id: "lead-1" })).toMatchObject({ status: "closed" });

    const headerAction = await call("/api/collections/leads/actions/archive-all", {
      project: "project-a",
      token: admin,
      method: "POST",
      body: {},
    });
    expect(headerAction.status).toBe(200);
  });

  it("does not run an action that only another project declares", async () => {
    const res = await call("/api/collections/leads/views/open/actions/close", {
      project: "project-b",
      token: admin,
      method: "POST",
      body: { id: "lead-1" },
    });

    expect(res.status).toBe(404);
  });
});
