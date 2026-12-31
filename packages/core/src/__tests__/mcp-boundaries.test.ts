import { describe, it, expect } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createDyrectedApp } from "../app.js";
import { signCollectionToken } from "../auth/token.js";
import { createDyrectedAITools } from "../services/ai-tools.js";
import { InMemoryAdapter } from "./mocks.js";

process.env.DYRECTED_JWT_SECRET ??= "test-secret-for-mcp";

const review = {
  initialState: "draft",
  states: [{ name: "draft" }, { name: "review" }, { name: "published", published: true }, { name: "featured", published: true }],
  transitions: [
    { name: "publish", from: "review", to: "published" },
    { name: "feature", from: "draft", to: "featured" },
  ],
};

async function setup(overrides: Record<string, unknown> = {}) {
  const db = new InMemoryAdapter();
  const config = {
    db,
    strictFilters: false,
    mcp: { enabled: true },
    admin: { multiTenant: { tenantField: "tenantId", crossTenantRoles: ["admin"] } },
    collections: [
      {
        slug: "users",
        auth: true,
        fields: [{ name: "roles", type: "multiSelect", options: ["admin"] }, { name: "tenantId", type: "text" }],
      },
      {
        slug: "posts",
        audit: true,
        trash: true,
        fields: [
          { name: "title", type: "text" },
          { name: "body", type: "text" },
          { name: "kind", type: "text", required: true, defaultValue: "note" },
          { name: "tenantId", type: "text", required: true, admin: { filterable: false } },
        ],
      },
      { slug: "stories", workflow: review, fields: [{ name: "title", type: "text" }] },
      { slug: "events", audit: true, fields: [{ name: "name", type: "text" }] },
    ],
    globals: [
      {
        slug: "site",
        audit: true,
        access: { read: () => true },
        fields: [{ name: "tagline", type: "text" }, { name: "internal", type: "text", access: { read: () => false } }],
      },
    ],
    ...overrides,
  } as any;
  const app = await createDyrectedApp(config);

  await db.create({ collection: "users", data: { id: "boss", email: "boss@x.com", roles: ["admin"] } });
  const jwt = await signCollectionToken({ sub: "boss", email: "boss@x.com", collection: "users" });
  const admin = (path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) =>
    app.request(path, {
      method,
      headers: { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json", ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  const tokenFor = async (mode: string) =>
    ((await (await admin("/api/mcp/tokens", "POST", { name: mode, mode, tenantId: "t1" })).json()) as any).token as string;

  const agentFor = async (mode: string) => {
    const token = await tokenFor(mode);
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
        fetch: (async (input: any, init: any) => app.request(String(input), init)) as typeof fetch,
      }),
    );
    return async (name: string, args: Record<string, unknown> = {}) => {
      const result = (await client.callTool({ name, arguments: args })) as any;
      return { ...JSON.parse(result.content[0].text), isError: Boolean(result.isError) };
    };
  };

  const post = (id: string, tenantId: string, extra: Record<string, unknown> = {}) =>
    db.create({ collection: "posts", data: { id, title: id, kind: "note", tenantId, ...extra } });

  return { db, config, app, admin, agentFor, tokenFor, post };
}

describe("a tenant-bound token whose owner may cross tenants", () => {
  it("cannot move a record into another tenant", async () => {
    const { db, agentFor, post } = await setup();
    await post("a", "t1");
    const call = await agentFor("publish");
    const { revision } = await call("getDocument", { collection: "posts", id: "a" });
    const result = await call("updateDocument", {
      collection: "posts",
      id: "a",
      data: { tenantId: "t2" },
      baseRevision: revision,
    });
    expect(result.code).toBe("ACCESS_DENIED");
    expect(((await db.findOne({ collection: "posts", id: "a" })) as any).tenantId).toBe("t1");
  });

  it("stays scoped when the tenant field is not filterable", async () => {
    const { agentFor, post } = await setup();
    await post("a", "t1");
    await post("b", "t2");
    const call = await agentFor("read");
    const found = await call("queryCollection", { collection: "posts" });
    expect(found.docs.map((d: any) => d.id)).toEqual(["a"]);
    const counted = await call("aggregateCollection", { collection: "posts", aggregates: { n: { count: "*" } } });
    expect(counted.result.n).toBe(1);
  });

  it("creates a proposed record in the tenant it was proposed for", async () => {
    const { db, admin, agentFor } = await setup();
    const call = await agentFor("propose");
    const { proposalId } = await call("proposeCreateDocument", {
      collection: "posts",
      data: { title: "New" },
      summary: "Add a post",
    });
    expect(proposalId).toBeTruthy();
    const res = await admin(`/api/ai/actions/${proposalId}/execute`, "POST", {});
    expect(res.status).toBe(200);
    const [created] = (await db.find({ collection: "posts" })).docs as any[];
    expect(created).toMatchObject({ tenantId: "t1", kind: "note" });
  });
});

describe("agent writes", () => {
  it("counts defaults and the tenant stamp before reporting a required field missing", async () => {
    const { agentFor } = await setup();
    const call = await agentFor("publish");
    const result = await call("createDocument", { collection: "posts", data: { title: "New" } });
    expect(result.isError).toBe(false);
    expect(result.doc).toMatchObject({ tenantId: "t1", kind: "note" });
  });

  it("refuses to save a mask over personal data", async () => {
    const { db, agentFor, post } = await setup({ ai: { pii: { enabled: true } } });
    await post("a", "t1", { body: "Write to jane.doe@example.com today" });
    const call = await agentFor("publish");
    const { doc, revision } = await call("getDocument", { collection: "posts", id: "a" });
    const result = await call("updateDocument", {
      collection: "posts",
      id: "a",
      data: { body: doc.body.replace("today", "tomorrow") },
      baseRevision: revision,
    });
    expect(result.code).toBe("MASKED_VALUE");
    expect(((await db.findOne({ collection: "posts", id: "a" })) as any).body).toContain("jane.doe@example.com");
  });

  it("reports a failed publish without losing the ID of the saved draft", async () => {
    const { db, agentFor } = await setup();
    const call = await agentFor("publish");
    const result = await call("createDocument", { collection: "stories", data: { title: "S" }, publish: true });
    expect(result.isError).toBe(false);
    expect(result.publishError).toContain("not published");
    expect(result.doc.id).toBeTruthy();
    expect((await db.find({ collection: "stories" })).total).toBe(1);
  });

  it("asks for publish scope for every published state", async () => {
    const { db, agentFor } = await setup();
    await db.create({ collection: "stories", data: { id: "s", title: "S" } });
    const call = await agentFor("draft");
    const result = await call("transitionDocument", { collection: "stories", id: "s", transition: "feature" });
    expect(result.code).toBe("MCP_SCOPE_REQUIRED");
  });
});

describe("proposals whose target is gone", () => {
  it("still lists the queue", async () => {
    const { db, config, agentFor } = await setup();
    await db.create({ collection: "events", data: { id: "e", name: "Launch" } });
    const call = await agentFor("propose");
    await call("proposeUpdateDocument", { collection: "events", id: "e", data: { name: "Party" }, summary: "Rename" });
    config.collections = config.collections.filter((c: any) => c.slug !== "events");
    const app = await createDyrectedApp(config);
    const jwt = await signCollectionToken({ sub: "boss", email: "boss@x.com", collection: "users" });
    const res = await app.request("/api/ai/actions", { headers: { Authorization: `Bearer ${jwt}` } });
    expect(res.status).toBe(200);
    expect(((await res.json()) as any).docs[0]).toMatchObject({ beforeSnapshot: null, proposedData: {} });
  });
});

describe("request limits", () => {
  it("counts every message in a batch", async () => {
    const { app, tokenFor } = await setup({ mcp: { enabled: true, rateLimitPerMinute: 3 } });
    const token = await tokenFor("read");
    const batch = Array.from({ length: 4 }, (_, id) => ({ jsonrpc: "2.0", id, method: "ping" }));
    const res = await app.request("/api/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(batch),
    });
    expect(res.status).toBe(429);
  });
});

describe("history of an audited global", () => {
  it("is readable by someone who may update it, without restricted fields", async () => {
    const { db, app, admin } = await setup();
    await db.updateGlobal({ slug: "site", data: { tagline: "Old", internal: "hidden" } });
    await admin("/api/globals/site", "PATCH", { tagline: "New" });
    const res = (await (await admin("/api/audit")).json()) as any;
    const entry = res.docs.find((d: any) => d.collection === "global:site");
    expect(JSON.parse(entry.changes).before).toEqual({ tagline: "Old" });
    const anonymous = (await (await app.request("/api/audit")).json()) as any;
    expect(anonymous.docs?.some((d: any) => d.collection === "global:site") ?? false).toBe(false);
  });
});

describe("the in-admin assistant", () => {
  it("creates in the tenant chosen in the admin", async () => {
    const { db, config } = await setup();
    const tools = createDyrectedAITools({
      db,
      config,
      user: { sub: "boss", id: "boss", roles: ["admin"], collection: "users" } as any,
      projectId: "default",
      selectedTenant: "t2",
    });
    const result = await tools.proposeCreateDocument.execute(
      { collection: "posts", data: { title: "New" }, summary: "Add" },
      {} as any,
    );
    expect(result.error).toBeUndefined();
    expect(result.proposedData.tenantId).toBe("t2");
  });
});

describe("approving what a disabled person proposed", () => {
  it("is refused", async () => {
    const { db, app, agentFor, post } = await setup();
    await post("a", "t1");
    const call = await agentFor("propose");
    const { proposalId } = await call("proposeUpdateDocument", {
      collection: "posts",
      id: "a",
      data: { title: "Changed" },
      summary: "Retitle",
    });
    await db.update({ collection: "users", id: "boss", data: { status: "disabled" } });
    await db.create({ collection: "users", data: { id: "two", email: "two@x.com", roles: ["admin"] } });
    const jwt = await signCollectionToken({ sub: "two", email: "two@x.com", collection: "users" });
    const res = await app.request(`/api/ai/actions/${proposalId}/execute`, {
      method: "POST",
      headers: { Authorization: `Bearer ${jwt}` },
    });
    expect(res.status).toBe(403);
    expect(((await db.findOne({ collection: "posts", id: "a" })) as any).title).toBe("a");
  });
});

describe("search by meaning", () => {
  it("is offered only when the app has its own embedding key", async () => {
    const names = async (overrides: Record<string, unknown>) => {
      const { app, tokenFor } = await setup(overrides);
      const res = await app.request("/api/mcp", {
        method: "POST",
        headers: { Authorization: `Bearer ${await tokenFor("read")}`, "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      });
      return ((await res.json()) as any).result.tools.map((tool: any) => tool.name);
    };
    const keys = ["OPENAI_API_KEY", "OPENROUTER_API_KEY", "GEMINI_API_KEY", "GOOGLE_GENERATIVE_AI_API_KEY"];
    const saved = keys.map((key) => [key, process.env[key]] as const);
    for (const key of keys) delete process.env[key];
    try {
      expect(await names({})).not.toContain("searchContent");
      expect(await names({ ai: { provider: "openai", apiKey: "sk-test" } })).toContain("searchContent");
    } finally {
      for (const [key, value] of saved) if (value !== undefined) process.env[key] = value;
    }
  });
});
