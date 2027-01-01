import { describe, it, expect } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createDyrectedApp } from "../app.js";
import { signCollectionToken } from "../auth/token.js";
import { isPublicAddress, safeFetch } from "../utils/safe-fetch.js";
import { validateDocumentData } from "../utils/validate-document.js";
import type { DyrectedConfig } from "../types/index.js";
import { InMemoryAdapter } from "./mocks.js";

process.env.DYRECTED_JWT_SECRET ??= "test-secret-for-mcp";

const hero = { slug: "hero", fields: [{ name: "heading", type: "text" as const, required: true }] };

async function setup(overrides: Partial<DyrectedConfig> = {}) {
  const db = new InMemoryAdapter();
  const app = await createDyrectedApp({
    db,
    mcp: { enabled: true, media: { enabled: true, maxBytes: 1000 } },
    storage: {
      upload: async ({ filename }: { filename: string }) => ({ filename, url: `https://cdn.test/${filename}` }),
      delete: async () => {},
      getURL: ({ filename }: { filename: string }) => `https://cdn.test/${filename}`,
    },
    collections: [
      {
        slug: "users",
        auth: true,
        fields: [
          { name: "roles", type: "multiSelect", options: ["admin", "editor", "viewer"] },
        ],
        access: { read: "user != null" },
      },
      { slug: "media", upload: true, fields: [{ name: "alt", type: "text" }] },
      {
        slug: "pages",
        drafts: true,
        trash: true,
        fields: [
          { name: "title", type: "text", required: true },
          { name: "slug", type: "text", unique: true },
          { name: "layout", type: "blocks", blocks: [hero] },
        ],
      },
      { slug: "faqs", trash: true, audit: true, fields: [{ name: "question", type: "text" }] },
      { slug: "logs", trash: false, fields: [{ name: "line", type: "text" }] },
      { slug: "secrets", fields: [{ name: "value", type: "text" }] },
    ],
    globals: [
      { slug: "site", audit: true, fields: [{ name: "tagline", type: "text" }] },
      { slug: "footer", fields: [{ name: "note", type: "text" }] },
    ],
    ...overrides,
  } as any);

  const signIn = async (id: string, roles: string[], extra: Record<string, unknown> = {}) => {
    await db.create({ collection: "users", data: { id, email: `${id}@x.com`, password: "hash", roles, ...extra } });
    const jwt = await signCollectionToken({ sub: id, email: `${id}@x.com`, collection: "users" });
    return (path: string, method = "GET", body?: unknown) =>
      app.request(path, {
        method,
        headers: { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
  };
  const admin = await signIn("boss", ["admin"]);
  const bossJwt = await signCollectionToken({ sub: "boss", email: "boss@x.com", collection: "users" });
  /** An admin request that names its project, as the admin UI does on a host with more than one. */
  const asProject = (projectId: string, path: string, method = "GET", body?: unknown) =>
    app.request(path, {
      method,
      headers: { Authorization: `Bearer ${bossJwt}`, "Content-Type": "application/json", "X-Project-Id": projectId },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  const createToken = async (mode: string, call = admin, extra: Record<string, unknown> = {}) => {
    const res = await call("/api/mcp/tokens", "POST", { name: `${mode} token`, mode, access: "all", ...extra });
    const json = (await res.json()) as any;
    return { status: res.status, ...json };
  };

  const connect = async (token: string) => {
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
        fetch: (async (input: any, init: any) => app.request(String(input), init)) as typeof fetch,
      }),
    );
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const result = (await client.callTool({ name, arguments: args })) as any;
      return { ...JSON.parse(result.content[0].text), isError: Boolean(result.isError) };
    };
    return { client, call };
  };
  const agentFor = async (mode: string) => connect((await createToken(mode)).token);

  const rpc = (headers: Record<string, string>, method = "tools/list") =>
    app.request("/api/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method }),
    });

  return { db, app, admin, asProject, signIn, createToken, connect, agentFor, rpc };
}

describe("MCP status", () => {
  it("passes on the host's sign-in address, and none when unset", async () => {
    const signIn = { url: "https://mcp.example.com", projectName: "Bakery Site" };
    const hosted = await setup({ mcp: { enabled: true, signIn } });
    expect(await (await hosted.admin("/api/mcp/status")).json()).toMatchObject({ signIn });

    const selfHosted = await setup();
    expect(await (await selfHosted.admin("/api/mcp/status")).json()).toMatchObject({ signIn: null });
  });
});

describe("MCP authentication", () => {
  it("is off unless the project turns it on", async () => {
    const { rpc } = await setup({ mcp: undefined });
    const res = await rpc({ Authorization: "Bearer dy_mcp_x" });
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: "MCP_DISABLED" });
  });

  it("refuses project keys with a reason and offers no OAuth discovery", async () => {
    const { rpc } = await setup();
    for (const [headers, status, code] of [
      [{ "x-api-key": "dy_pk_abc" }, 401, "PUBLISHABLE_KEY_NOT_ALLOWED"],
      [{ Authorization: "Bearer dy_sk_abc" }, 403, "SECRET_KEY_NOT_ALLOWED"],
      [{}, 401, "INVALID_MCP_TOKEN"],
      [{ Authorization: "Bearer dy_mcp_wrong" }, 401, "INVALID_MCP_TOKEN"],
    ] as const) {
      const res = await rpc(headers as Record<string, string>);
      expect(res.status).toBe(status);
      expect(await res.json()).toMatchObject({ code });
      expect(res.headers.get("www-authenticate")).toBeNull();
    }
  });

  it("answers 405 to GET and 403 to a foreign origin", async () => {
    const { app, rpc, createToken } = await setup();
    expect((await app.request("/api/mcp")).status).toBe(405);
    const { token } = await createToken("read");
    const res = await rpc({ Authorization: `Bearer ${token}`, Origin: "https://evil.test", Host: "localhost" });
    expect(res.status).toBe(403);
  });

  it("stores only a hash and stops a revoked token at once", async () => {
    const { db, admin, createToken, rpc } = await setup();
    const { token, record } = await createToken("read");
    const stored = (await db.findOne({ collection: "__mcpTokens", id: record.id })) as any;
    expect(JSON.stringify(stored)).not.toContain(token);
    const listed = (await (await admin("/api/mcp/tokens")).json()) as any;
    expect(listed.tokens[0]).not.toHaveProperty("tokenHash");
    expect((await rpc({ Authorization: `Bearer ${token}` })).status).toBe(200);
    await admin(`/api/mcp/tokens/${record.id}`, "DELETE");
    expect((await rpc({ Authorization: `Bearer ${token}` })).status).toBe(401);
  });

  it("caps a token by its owner's role, now and later", async () => {
    const { db, signIn, createToken, connect } = await setup({
      admin: { user: "users" },
      mcp: { enabled: true, tokenAccess: { create: "user != null" } },
    } as any);
    const boss2 = await signIn("boss2", ["admin"]);
    const editor = await signIn("ed", ["editor"]);
    const editorTry = await createToken("publish", editor);
    expect([401, 403]).toContain(editorTry.status);

    const { token } = await createToken("publish", boss2);
    const before = await connect(token);
    expect((await before.client.listTools()).tools.map((t) => t.name)).toContain("updateGlobal");

    await db.update({ collection: "users", id: "boss2", data: { roles: ["viewer"] } });
    const after = await connect(token);
    const names = (await after.client.listTools()).tools.map((t) => t.name);
    expect(names).not.toContain("updateGlobal");
    expect(names).not.toContain("proposeUpdateDocument");
    expect((await after.call("updateGlobal", { global: "site", data: {}, baseRevision: "x" })).code).toBe("MCP_SCOPE_REQUIRED");
  });

  it("revokes the token of a removed user", async () => {
    const { db, createToken, rpc } = await setup();
    const { token, record } = await createToken("read");
    await db.delete({ collection: "users", id: "boss" });
    const res = await rpc({ Authorization: `Bearer ${token}` });
    expect(await res.json()).toMatchObject({ code: "MCP_TOKEN_OWNER_REMOVED" });
    expect(((await db.findOne({ collection: "__mcpTokens", id: record.id })) as any).revokedAt).toBeTruthy();
  });

  it("limits requests per token", async () => {
    const { createToken, rpc } = await setup({ mcp: { enabled: true, rateLimitPerMinute: 2 } });
    const { token } = await createToken("read");
    const headers = { Authorization: `Bearer ${token}` };
    await rpc(headers);
    await rpc(headers);
    const res = await rpc(headers);
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
  });
});

describe("MCP protocol and visibility", () => {
  it("lists annotated tools that match the preset", async () => {
    const { agentFor } = await setup();
    const read = await agentFor("read");
    const names = (await read.client.listTools()).tools.map((t) => t.name);
    expect(names).toContain("queryCollection");
    for (const tool of (await read.client.listTools()).tools) expect(tool.title, tool.name).toMatch(/^[A-Z]/);
    expect(names.some((n) => n.startsWith("propose") || n.startsWith("create") || n.startsWith("upload"))).toBe(false);

    const publish = await agentFor("publish");
    const tools = (await publish.client.listTools()).tools;
    for (const tool of tools) {
      for (const hint of ["readOnlyHint", "destructiveHint", "openWorldHint"] as const) {
        expect(tool.annotations?.[hint], `${tool.name} ${hint}`).toBeTypeOf("boolean");
      }
    }
    const hints = (name: string) => tools.find((t) => t.name === name)?.annotations;
    expect(hints("queryCollection")).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
    expect(hints("proposeDeleteDocument")).toMatchObject({ readOnlyHint: false, destructiveHint: false, openWorldHint: false });
    expect(hints("createDocument")).toMatchObject({ readOnlyHint: false, destructiveHint: false, openWorldHint: true });
    expect(hints("updateDocument")).toMatchObject({ readOnlyHint: false, destructiveHint: true, openWorldHint: true });
    expect(publish.client.getInstructions()).toContain("can change the live site");
  });

  it("hides auth, internal and excluded collections everywhere", async () => {
    const { agentFor } = await setup({ mcp: { enabled: true, excludeCollections: ["secrets"] } });
    const { client, call } = await agentFor("publish");
    const listed = (await call("listCollections")).collections.map((c: any) => c.slug);
    expect(listed).toContain("pages");
    for (const slug of ["users", "secrets", "__mcpTokens", "__audit"]) {
      expect(listed).not.toContain(slug);
      expect((await call("queryCollection", { collection: slug })).isError).toBe(true);
    }
    const schema = await client.readResource({ uri: "dyrected://schema" });
    expect((schema.contents[0] as any).text).not.toMatch(/"slug":"(users|secrets|__mcpTokens)"/);
    const openapi = await client.readResource({ uri: "dyrected://openapi" });
    expect((openapi.contents[0] as any).text).not.toContain("/api/collections/secrets");
    expect((await client.listResourceTemplates()).resourceTemplates).toHaveLength(2);
  });

  it("keeps a token inside its collection allowlist", async () => {
    const { createToken, admin, connect } = await setup();
    const { token } = await createToken("read", admin, { access: { collections: ["faqs"], globals: [] } });
    const { call } = await connect(token);
    expect((await call("listCollections")).collections.map((c: any) => c.slug)).toEqual(["faqs"]);
    expect((await call("queryCollection", { collection: "pages" })).isError).toBe(true);
  });

  it("treats an empty allowlist as nothing, not everything", async () => {
    const { createToken, admin, connect } = await setup();
    const { token } = await createToken("read", admin, { access: { collections: [], globals: ["site"] } });
    const { call } = await connect(token);
    expect((await call("listCollections")).collections).toEqual([]);
    expect((await call("listGlobals")).globals.map((g: any) => g.slug)).toEqual(["site"]);
  });

  it("rejects unknown arguments", async () => {
    const { agentFor } = await setup();
    const { call } = await agentFor("read");
    expect((await call("queryCollection", { collection: "faqs", sql: "drop" })).code).toBe("INVALID_ARGUMENTS");
  });
});

describe("MCP content access", () => {
  const FAQS = { collections: ["faqs"], globals: [] };

  it("asks for a choice and accepts only content that agents may see", async () => {
    const { createToken, admin } = await setup();
    for (const access of [undefined, "everything", { collections: [] }, { collections: [], globals: [] }]) {
      expect((await createToken("read", admin, { access })).status).toBe(400);
    }
    for (const slug of ["users", "__mcpTokens", "nope"]) {
      const made = await createToken("read", admin, { access: { collections: [slug], globals: [] } });
      expect(made).toMatchObject({ status: 400, message: expect.stringContaining(slug) });
    }
    expect((await createToken("read", admin, { access: FAQS })).record).toMatchObject(FAQS);
  });

  it("changes a connected tool's content from its next request, without a new token", async () => {
    const { admin, createToken, connect } = await setup();
    const { token, record } = await createToken("read", admin);
    const { call } = await connect(token);
    const slugs = async () => (await call("listCollections")).collections.map((c: any) => c.slug);
    expect(await slugs()).toContain("pages");

    expect((await admin(`/api/mcp/tokens/${record.id}`, "PATCH", { access: FAQS })).status).toBe(200);
    expect(await slugs()).toEqual(["faqs"]);
    expect((await call("queryCollection", { collection: "pages" })).isError).toBe(true);

    expect((await admin(`/api/mcp/tokens/${record.id}`, "PATCH", { access: "all" })).status).toBe(200);
    expect(await slugs()).toContain("pages");
    expect((await admin(`/api/mcp/tokens/${record.id}`, "PATCH", {})).status).toBe(400);
  });

  it("lets only the owner or an admin change it, and never the tool itself", async () => {
    const { app, admin, createToken, signIn } = await setup();
    const { token, record } = await createToken("read", admin, { access: FAQS });
    const path = `/api/mcp/tokens/${record.id}`;

    const editor = await signIn("ed", ["editor"]);
    expect([403, 404]).toContain((await editor(path, "PATCH", { access: "all" })).status);

    const asTool = await app.request(path, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ access: "all" }),
    });
    expect([401, 403]).toContain(asTool.status);

    await admin(path, "DELETE");
    expect((await admin(path, "PATCH", { access: "all" })).status).toBe(404);
  });

  it("hides earlier proposals once their content is taken away", async () => {
    const { admin, createToken, connect } = await setup();
    const { token, record } = await createToken("propose", admin);
    const { call } = await connect(token);
    const made = await call("proposeCreateDocument", {
      collection: "pages",
      data: { title: "About", slug: "about" },
      summary: "Add an about page",
    });
    expect((await call("listProposals")).proposals).toHaveLength(1);

    await admin(`/api/mcp/tokens/${record.id}`, "PATCH", { access: FAQS });
    expect((await call("listProposals")).proposals).toEqual([]);
    expect((await call("getProposal", { proposalId: made.proposalId })).code).toBe("PROPOSAL_NOT_FOUND");
  });
});

describe("MCP proposals", () => {
  it("queues, reviews and publishes a change with attribution", async () => {
    const { db, admin, agentFor } = await setup();
    const { call } = await agentFor("propose");
    const made = await call("proposeCreateDocument", {
      collection: "pages",
      data: { title: "About", slug: "about", layout: [{ blockType: "hero", heading: "Hi" }] },
      summary: "Add an about page",
    });
    expect(made).toMatchObject({ status: "pending", isError: false });
    expect(new Date(made.expiresAt).getTime()).toBeGreaterThan(Date.now() + 6 * 24 * 3600 * 1000);
    expect((await db.find({ collection: "pages" })).total).toBe(0);

    const queue = (await (await admin("/api/ai/actions?status=pending&source=mcp")).json()) as any;
    expect(queue.docs).toHaveLength(1);
    expect(queue.docs[0]).toMatchObject({ tokenName: "propose token", canSaveDraft: true });

    const approved = (await (await admin(`/api/ai/actions/${made.proposalId}/execute`, "POST", { publish: true })).json()) as any;
    expect(approved.publishError).toBeUndefined();
    const page = (await db.find({ collection: "pages" })).docs[0] as any;
    expect(page.__workflow.state).toBe("published");
    expect(await call("getProposal", { proposalId: made.proposalId })).toMatchObject({
      status: "executed",
      live: true,
      outcome: "Approved. The change is live.",
    });
  });

  it("saves a draft by default and keeps the live copy", async () => {
    const { db, app, admin, agentFor } = await setup();
    const publisher = await agentFor("publish");
    const page = await publisher.call("createDocument", { collection: "pages", data: { title: "Live" }, publish: true });
    const { call } = await agentFor("propose");
    const made = await call("proposeUpdateDocument", {
      collection: "pages",
      id: page.doc.id,
      data: { title: "Draft" },
      summary: "rename",
    });
    await admin(`/api/ai/actions/${made.proposalId}/execute`, "POST", {});
    const stored = (await db.findOne({ collection: "pages", id: page.doc.id })) as any;
    expect(stored.title).toBe("Draft");
    expect(stored.__published.title).toBe("Live");
    const visitor = (await (await app.request(`/api/collections/pages/${page.doc.id}`)).json()) as any;
    expect(visitor.title).toBe("Live");
  });

  it("tells the agent why a proposal was rejected", async () => {
    const { admin, agentFor } = await setup();
    const { call } = await agentFor("propose");
    const made = await call("proposeUpdateGlobal", { global: "site", data: { tagline: "New" }, summary: "s" });
    await admin(`/api/ai/actions/${made.proposalId}/reject`, "POST", { reason: "Too casual" });
    expect(await call("getProposal", { proposalId: made.proposalId })).toMatchObject({
      status: "rejected",
      reason: "Too casual",
    });
  });

  it("validates blocks and unknown fields before queuing", async () => {
    const { db, agentFor } = await setup();
    const { call } = await agentFor("propose");
    const result = await call("proposeCreateDocument", {
      collection: "pages",
      data: { title: "x", colour: "red", layout: [{ blockType: "nope" }, { blockType: "hero" }] },
      summary: "s",
    });
    expect(result.code).toBe("VALIDATION_FAILED");
    expect(result.error).toContain("colour");
    expect(result.error).toContain("layout.0.blockType");
    expect(result.error).toContain("layout.1.heading");
    expect((await db.find({ collection: "_dyrected_ai_actions" })).total).toBe(0);
  });
});

describe("MCP direct writes", () => {
  it("edits drafts without touching the live site, and refuses the rest", async () => {
    const { agentFor } = await setup();
    const { call } = await agentFor("draft");
    const page = await call("createDocument", { collection: "pages", data: { title: "Draft" } });
    expect(page.doc._workflow.state).toBe("draft");
    expect((await call("createDocument", { collection: "pages", data: { title: "x" }, publish: true })).code).toBe(
      "MCP_SCOPE_REQUIRED",
    );
    expect((await call("createDocument", { collection: "faqs", data: { question: "?" } })).code).toBe("MCP_SCOPE_REQUIRED");
    expect((await call("transitionDocument", { collection: "pages", id: page.doc.id, transition: "publish" })).code).toBe(
      "MCP_SCOPE_REQUIRED",
    );
  });

  it("publishes and unpublishes through the workflow", async () => {
    const { agentFor } = await setup();
    const { call } = await agentFor("publish");
    const page = await call("createDocument", { collection: "pages", data: { title: "T" } });
    const live = await call("transitionDocument", { collection: "pages", id: page.doc.id, transition: "publish" });
    expect(live.doc._workflow.state).toBe("published");
    const down = await call("transitionDocument", { collection: "pages", id: page.doc.id, transition: "unpublish" });
    expect(down.doc._workflow.state).toBe("draft");
  });

  it("requires audit and a current revision for live changes", async () => {
    const { db, agentFor } = await setup();
    const { call } = await agentFor("publish");
    expect((await call("updateGlobal", { global: "footer", data: { note: "x" }, baseRevision: "a" })).code).toBe(
      "AUDIT_REQUIRED",
    );
    const read = await call("getGlobalSchema", { global: "site" });
    const ok = await call("updateGlobal", { global: "site", data: { tagline: "Hello" }, baseRevision: read.revision });
    expect(ok.data.tagline).toBe("Hello");
    expect((await call("updateGlobal", { global: "site", data: { tagline: "B" }, baseRevision: read.revision })).code).toBe(
      "STALE_DOCUMENT",
    );
    const audit = (await db.find({ collection: "__audit" })).docs as any[];
    expect(audit).toContainEqual(expect.objectContaining({ collection: "global:site", source: "mcp", tokenName: "publish token" }));
  });

  it("upserts without duplicating, and logs without values", async () => {
    const { db, agentFor } = await setup();
    const { call } = await agentFor("publish");
    const args = { collection: "pages", matchField: "slug", data: { title: "Private words", slug: "home" } };
    const first = await call("upsertDocument", args);
    const second = await call("upsertDocument", args);
    expect(first.created).toBe(true);
    expect(second).toMatchObject({ created: false, unchanged: true });
    expect((await db.find({ collection: "pages" })).total).toBe(1);
    expect((await call("upsertDocument", { ...args, data: { title: "New", slug: "home" } })).code).toBe("INVALID_ARGUMENTS");
    const changed = await call("upsertDocument", { ...args, data: { title: "New", slug: "home" }, baseRevision: second.revision });
    expect(changed.doc.title).toBe("New");
    const logs = (await db.find({ collection: "__mcpLogs" })).docs as any[];
    expect(logs.length).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify(logs)).not.toContain("Private words");
  });

  it("trashes and restores, and never deletes for good", async () => {
    const { db, agentFor } = await setup();
    const { client, call } = await agentFor("publish");
    expect((await client.listTools()).tools.map((t) => t.name).some((n) => /purge|empty|permanent/i.test(n))).toBe(false);
    const faq = await call("createDocument", { collection: "faqs", data: { question: "Why?" } });
    await call("trashDocument", { collection: "faqs", id: faq.doc.id, baseRevision: faq.revision });
    expect((await db.find({ collection: "faqs" })).total).toBe(0);
    const trash = await call("listTrash", { collection: "faqs" });
    const back = await call("restoreDocument", { collection: "faqs", trashId: trash.entries[0].trashId });
    expect(back.doc.question).toBe("Why?");
    const log = await call("createDocument", { collection: "logs", data: { line: "x" } });
    expect((await call("trashDocument", { collection: "logs", id: log.doc.id, baseRevision: log.revision })).code).toBe(
      "TRASH_DISABLED",
    );
  });

  it("uploads allowed files within the size limit", async () => {
    const { agentFor } = await setup();
    const { call } = await agentFor("draft");
    const file = { filename: "a.png", mimeType: "image/png", base64: Buffer.from("png").toString("base64"), alt: "A" };
    const done = await call("uploadMediaBase64", file);
    expect(done.url).toContain("https://cdn.test/");
    expect((await call("listMedia")).media[0]).toMatchObject({ alt: "A" });
    expect((await call("uploadMediaBase64", { ...file, mimeType: "text/html", filename: "a.html" })).code).toBe(
      "FILE_TYPE_NOT_ALLOWED",
    );
    expect((await call("uploadMediaBase64", { ...file, base64: "A".repeat(4000) })).code).toBe("FILE_TOO_LARGE");
    expect((await call("uploadMediaFromUrl", { url: "https://127.0.0.1/a.png" })).code).toBe("FETCH_REFUSED");
  });
});

describe("MCP in a multi-tenant app", () => {
  it("keeps a token inside its tenant", async () => {
    const { db, createToken, connect, admin } = await setup({
      admin: { multiTenant: { tenantField: "tenantId", crossTenantRoles: ["admin"] } },
      collections: [
        { slug: "users", auth: true, fields: [{ name: "roles", type: "multiSelect", options: ["admin"] }] },
        { slug: "posts", fields: [{ name: "title", type: "text" }, { name: "tenantId", type: "text" }] },
      ],
      globals: [],
    } as any);
    await db.create({ collection: "posts", data: { id: "a", title: "A", tenantId: "t1" } });
    await db.create({ collection: "posts", data: { id: "b", title: "B", tenantId: "t2" } });
    expect((await createToken("propose")).status).toBe(400);
    const { token } = await createToken("propose", admin, { tenantId: "t1" });
    const { call } = await connect(token);
    expect((await call("queryCollection", { collection: "posts" })).docs.map((d: any) => d.id)).toEqual(["a"]);
    expect((await call("getDocument", { collection: "posts", id: "b" })).isError).toBe(true);
    expect((await call("aggregateCollection", { collection: "posts", aggregates: { n: { count: "*" } } })).result.n).toBe(1);
    expect((await call("proposeUpdateDocument", { collection: "posts", id: "b", data: { title: "x" }, summary: "s" })).isError).toBe(true);
  });
});

describe("MCP configured per request, as on Cloud", () => {
  it("reads the switch from onSchemaFetch, and lets static `enabled: false` win", async () => {
    let dynamic = false;
    const onSchemaFetch = async () => ({ collections: [], globals: [], ...(dynamic ? { mcp: { enabled: true } } : {}) });
    const cloud = await setup({ mcp: undefined, onSchemaFetch } as any);
    const project = { "X-Project-Id": "acme" };
    const statusOf = async (app: typeof cloud) =>
      ((await (await app.asProject("acme", "/api/mcp/status")).json()) as any).enabled;
    expect(await statusOf(cloud)).toBe(false);
    dynamic = true;
    expect(await statusOf(cloud)).toBe(true);
    const made = await cloud.asProject("acme", "/api/mcp/tokens", "POST", { name: "t", mode: "read", access: "all" });
    const { token } = (await made.json()) as any;
    const auth = { Authorization: `Bearer ${token}` };
    expect((await cloud.rpc({ ...auth, ...project })).status).toBe(200);
    expect((await cloud.rpc({ ...auth, "X-Project-Id": "other" })).status).not.toBe(200);

    const off = await setup({ mcp: { enabled: false }, onSchemaFetch } as any);
    expect(await statusOf(off)).toBe(false);
  });
});

describe("safe fetching", () => {
  it("knows private addresses", () => {
    for (const address of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.0.1", "::1", "fd00::1", "::ffff:127.0.0.1", "0.0.0.0"]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
    expect(isPublicAddress("93.184.216.34")).toBe(true);
  });

  it("refuses plain http and a name that resolves inward", async () => {
    await expect(safeFetch("http://example.com/a", { maxBytes: 10 })).rejects.toThrow("https");
    await expect(
      safeFetch("https://internal.test/a", { maxBytes: 10, resolve: async () => [{ address: "10.0.0.1", family: 4 }] }),
    ).rejects.toThrow("public address");
  });
});

describe("validateDocumentData", () => {
  it("checks options, lengths and only present fields for a patch", () => {
    const fields = [
      { name: "kind", type: "select", options: ["a", "b"], required: true },
      { name: "note", type: "text", maxLength: 3 },
      { name: "link", type: "url" },
    ] as any;
    expect(validateDocumentData(fields, { note: "toolong", link: "javascript:alert(1)" }, { partial: true }).map((i) => i.code)).toEqual([
      "TOO_LONG",
      "INVALID",
    ]);
    expect(validateDocumentData(fields, { kind: "z" }, { partial: true })[0]!.code).toBe("INVALID_OPTION");
    expect(validateDocumentData(fields, {})[0]).toMatchObject({ path: "kind", code: "REQUIRED" });
  });
});

describe("what a connection is told about live changes", () => {
  const told = async (mode: string) => (await (await setup()).agentFor(mode)).client.getInstructions()!;

  it("never tells a propose-only token that some of its writes are live", async () => {
    const text = await told("propose");
    expect(text).toContain("cannot change published content by itself");
    expect(text).not.toContain("writing them is live");
    expect(text).toContain("an approved proposal for them is live at once");
  });

  it("warns a publishing token about what has no drafts", async () => {
    const text = await told("publish");
    expect(text).toContain("can change the live site");
    expect(text).toContain("so writing them is live");
  });

  it("says an approval without publishing only saved a draft", async () => {
    const { admin, agentFor } = await setup();
    const { call } = await agentFor("propose");
    const made = await call("proposeCreateDocument", { collection: "pages", data: { title: "New" }, summary: "Add" });
    await admin(`/api/ai/actions/${made.proposalId}/execute`, "POST", {});
    expect(await call("getProposal", { proposalId: made.proposalId })).toMatchObject({ status: "executed", live: false });
  });
});

describe("changing one value inside a field", () => {
  const layout = [
    { blockType: "hero", id: "b1", heading: "One" },
    { blockType: "hero", id: "b2", heading: "Two" },
  ];

  const draftPage = async () => {
    const ctx = await setup();
    const { call } = await ctx.agentFor("publish");
    const made = await call("createDocument", { collection: "pages", data: { title: "P", layout } });
    return { ...ctx, call, page: { id: made.doc.id as string, revision: made.revision as string } };
  };

  it("changes one row by position or id and keeps the rest", async () => {
    const { db, call, page } = await draftPage();
    const result = await call("updateDocument", {
      collection: "pages",
      id: page.id,
      set: { "layout.0.heading": "First", "layout.b2.heading": "Second" },
      baseRevision: page.revision,
    });
    expect(result.isError).toBe(false);
    const stored = (await db.findOne({ collection: "pages", id: page.id })) as any;
    expect(stored.layout).toMatchObject([
      { id: "b1", blockType: "hero", heading: "First" },
      { id: "b2", blockType: "hero", heading: "Second" },
    ]);
    expect(stored.title).toBe("P");
  });

  it("proposes the whole field it reaches into", async () => {
    const { admin, agentFor, page } = await draftPage();
    const { call } = await agentFor("propose");
    const made = await call("proposeUpdateDocument", {
      collection: "pages",
      id: page.id,
      set: { "layout.b2.heading": "Proposed" },
      summary: "Edit one heading",
    });
    expect(made.isError).toBe(false);
    const queue = (await (await admin("/api/ai/actions?status=pending")).json()) as any;
    expect(queue.docs[0].proposedData.layout.map((row: any) => row.heading)).toEqual(["One", "Proposed"]);
  });

  it("checks the result like any other update", async () => {
    const { call, page } = await draftPage();
    const result = await call("updateDocument", {
      collection: "pages",
      id: page.id,
      set: { "layout.0.heading": "" },
      baseRevision: page.revision,
    });
    expect(result).toMatchObject({ isError: true, code: "VALIDATION_FAILED" });
  });

  it.each([
    ["a row that is not there", { "layout.7.heading": "x" }],
    ["a whole field", { title: "x" }],
    ["a prototype key", { "layout.0.__proto__.polluted": "x" }],
  ])("refuses %s", async (_name, set) => {
    const { call, page } = await draftPage();
    const result = await call("updateDocument", { collection: "pages", id: page.id, set, baseRevision: page.revision });
    expect(result).toMatchObject({ isError: true, code: "INVALID_ARGUMENTS" });
    expect(({} as any).polluted).toBeUndefined();
  });
});

describe("what `set` refuses and gives away", () => {
  const guarded = {
    collections: [
      { slug: "users", auth: true, fields: [{ name: "roles", type: "multiSelect", options: ["admin"] }] },
      {
        slug: "pages",
        drafts: true,
        fields: [
          { name: "title", type: "text" },
          { name: "notes", type: "array", fields: [{ name: "text", type: "text" }], access: { read: () => false } },
          { name: "rows", type: "array", fields: [{ name: "text", type: "text" }, { name: "kind", type: "select", options: ["a"] }] },
        ],
      },
    ],
    globals: [],
  } as any;

  const seeded = async () => {
    const ctx = await setup(guarded);
    await ctx.db.create({
      collection: "pages",
      data: { id: "p1", title: "P", notes: [{ text: "secret" }], rows: [{ text: "one", kind: "a" }, { text: "two", kind: "gone" }] },
    });
    return { ...ctx, ...(await ctx.agentFor("propose")) };
  };
  const propose = (call: any, set: Record<string, unknown>) =>
    call("proposeUpdateDocument", { collection: "pages", id: "p1", set, summary: "s" });

  it("answers the same for a hidden field whatever it holds", async () => {
    const { call } = await seeded();
    const present = await propose(call, { "notes.0.text": "x" });
    const absent = await propose(call, { "notes.9.text": "x" });
    expect(present.isError).toBe(true);
    expect(present.error.replaceAll("notes.0", "notes.N")).toBe(absent.error.replaceAll("notes.9", "notes.N"));
  });

  it.each(["rows.undefined.text", "__workflow.state"])("refuses %s", async (path) => {
    const { call } = await seeded();
    expect(await propose(call, { [path]: "x" })).toMatchObject({ isError: true, code: "INVALID_ARGUMENTS" });
  });

  it("is not blocked by an older problem in another row", async () => {
    const { call } = await seeded();
    expect(await propose(call, { "rows.0.text": "new" })).toMatchObject({ isError: false, status: "pending" });
  });
});
