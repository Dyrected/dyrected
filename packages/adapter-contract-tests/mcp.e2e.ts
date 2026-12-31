import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDyrectedApp } from "../core/src/app.js";
import { signCollectionToken } from "../core/src/auth/token.js";

/**
 * The MCP flows that depend on how a database stores things: tokens, proposals and their revision check, workflow
 * drafts, audit rows, trash and restore.
 */
export function runMcpE2E(name: string, createAdapter: () => any, { skip = false } = {}) {
  describe.skipIf(skip)(`MCP on ${name}`, () => {
    const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const pages = `mcp_pages_${run}`;
    const users = `mcp_users_${run}`;
    const site = `mcp_site_${run}`;
    const userId = `u_${run}`;
    let db: any;
    let app: any;
    let admin: (path: string, method?: string, body?: unknown) => Promise<any>;
    let token: string;

    const call = async (tool: string, args: Record<string, unknown> = {}) => {
      const res = await app.request("/api/mcp", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: args } }),
      });
      const json = await res.json();
      if (!json.result) throw new Error(JSON.stringify(json));
      return { ...JSON.parse(json.result.content[0].text), isError: Boolean(json.result.isError) };
    };

    beforeAll(async () => {
      process.env.DYRECTED_JWT_SECRET ??= "test-secret-for-mcp";
      db = createAdapter();
      app = await createDyrectedApp({
        db,
        mcp: { enabled: true },
        collections: [
          { slug: users, auth: true, fields: [{ name: "roles", type: "json" }] },
          {
            slug: pages,
            drafts: true,
            trash: true,
            audit: true,
            fields: [
              { name: "title", type: "text", required: true },
              { name: "slug", type: "text" },
              { name: "views", type: "number" },
              { name: "layout", type: "blocks", blocks: [{ slug: "hero", fields: [{ name: "heading", type: "text" }] }] },
            ],
          },
        ],
        globals: [{ slug: site, audit: true, fields: [{ name: "tagline", type: "text" }] }],
      });
      await db.create({ collection: users, data: { id: userId, email: `${run}@x.test`, password: "hash", roles: ["admin"] } });
      const jwt = await signCollectionToken({ sub: userId, email: `${run}@x.test`, collection: users });
      admin = async (path, method = "GET", body) => {
        const res = await app.request(path, {
          method,
          headers: { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        return { status: res.status, ...(await res.json()) };
      };
      const created = await admin("/api/mcp/tokens", "POST", { name: "e2e", mode: "publish", expiresIn: "7d" });
      expect(created.status, JSON.stringify(created)).toBe(201);
      token = created.token;
    }, 120_000);

    afterAll(async () => {
      await db?.close?.();
    });

    it("lists and uses the token", async () => {
      const listed = await admin("/api/mcp/tokens");
      expect(listed.tokens.some((t: any) => t.name === "e2e")).toBe(true);
      expect((await call("listCollections")).collections.map((c: any) => c.slug)).toContain(pages);
    }, 60_000);

    it("approves a proposal against the record it was made from", async () => {
      const made = await call("createDocument", {
        collection: pages,
        data: { title: "One", slug: "one", views: 3, layout: [{ blockType: "hero", heading: "Hi" }] },
      });
      expect(made.isError, JSON.stringify(made)).toBe(false);
      const id = made.doc.id;

      const proposal = await call("proposeUpdateDocument", { collection: pages, id, data: { title: "Two" }, summary: "rename" });
      expect(proposal.isError, JSON.stringify(proposal)).toBe(false);
      const queue = await admin(`/api/ai/actions?status=pending&source=mcp&targetCollection=${pages}`);
      expect(queue.docs.map((a: any) => a.id)).toContain(proposal.proposalId);

      // Unchanged since it was proposed, so the revision must still match after a round trip through this database.
      const approved = await admin(`/api/ai/actions/${proposal.proposalId}/execute`, "POST", { publish: true });
      expect(approved.status, JSON.stringify(approved)).toBe(200);
      expect(approved.publishError).toBeUndefined();
      expect((await call("getDocument", { collection: pages, id })).doc.title).toBe("Two");

      const late = await call("proposeUpdateDocument", { collection: pages, id, data: { title: "Three" }, summary: "s" });
      const current = await call("getDocument", { collection: pages, id });
      const changed = await call("updateDocument", { collection: pages, id, data: { views: 4 }, baseRevision: current.revision });
      expect(changed.isError, JSON.stringify(changed)).toBe(false);
      const refused = await admin(`/api/ai/actions/${late.proposalId}/execute`, "POST", {});
      expect(refused.status).toBe(409);
      const stale = await call("updateDocument", { collection: pages, id, data: { views: 9 }, baseRevision: current.revision });
      expect(stale.code).toBe("STALE_DOCUMENT");
    }, 60_000);

    it("changes a global twice with fresh revisions", async () => {
      const first = await call("getGlobalSchema", { global: site });
      const one = await call("updateGlobal", { global: site, data: { tagline: "A" }, baseRevision: first.revision });
      expect(one.isError, JSON.stringify(one)).toBe(false);
      const two = await call("updateGlobal", { global: site, data: { tagline: "B" }, baseRevision: one.revision });
      expect(two.data.tagline).toBe("B");
    }, 60_000);

    it("trashes, restores, and keeps token attribution", async () => {
      const made = await call("createDocument", { collection: pages, data: { title: "Gone", slug: "gone" } });
      const id = made.doc.id;
      const trashed = await call("trashDocument", { collection: pages, id, baseRevision: made.revision });
      expect(trashed.isError, JSON.stringify(trashed)).toBe(false);
      const trash = await call("listTrash", { collection: pages });
      const entry = trash.entries.find((e: any) => e.documentId === id);
      const restored = await call("restoreDocument", { collection: pages, trashId: entry.trashId });
      expect(restored.doc.title).toBe("Gone");

      await new Promise((resolve) => setTimeout(resolve, 500));
      const audit = await db.find({ collection: "__audit", where: { documentId: { equals: id } }, limit: 20 });
      expect(audit.docs.length).toBeGreaterThan(0);
      expect(audit.docs.every((row: any) => row.source === "mcp" && row.tokenName === "e2e")).toBe(true);
    }, 60_000);
  });
}
