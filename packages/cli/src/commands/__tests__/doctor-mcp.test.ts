import { describe, expect, it } from "vitest";
import { tmpdir } from "node:os";
import { checkMcp } from "../../doctor/mcp-checks.js";

const config = (extra: Record<string, unknown> = {}) =>
  ({
    db: {},
    mcp: { enabled: true },
    collections: [
      { slug: "users", auth: true, fields: [] },
      { slug: "posts", audit: true, fields: [] },
    ],
    globals: [{ slug: "site", audit: true, fields: [] }],
    ...extra,
  }) as never;
const ids = (findings: Array<{ id: string }>) => findings.map((finding) => finding.id);

describe("doctor: MCP", () => {
  it("passes a well set up project and says nothing when MCP is off", () => {
    expect(ids(checkMcp(config(), tmpdir(), {}))).toEqual(["mcp.ready"]);
    expect(checkMcp(config({ mcp: undefined }), tmpdir(), {})).toEqual([]);
  });

  it("flags a token in a public variable as an error, even with MCP off", () => {
    const [finding] = checkMcp(config({ mcp: undefined }), tmpdir(), { VITE_MCP_TOKEN: "dy_mcp_abc", MCP_TOKEN: "dy_mcp_abc" });
    expect(finding).toMatchObject({ id: "mcp.public-token", level: "error" });
    expect(finding!.message).toContain("VITE_MCP_TOKEN");
  });

  it("names content that live changes and deletes will be refused for", () => {
    const findings = checkMcp(
      config({ collections: [{ slug: "faqs", trash: false, fields: [] }], globals: [{ slug: "footer", fields: [] }] }),
      tmpdir(),
      {},
    );
    expect(ids(findings)).toEqual(["mcp.audit-missing", "mcp.trash-disabled"]);
    expect(findings[0]!.message).toContain("faqs, footer");
  });

  it("does not ask for audit when nothing may publish", () => {
    const findings = checkMcp(
      config({ mcp: { enabled: true, allowedScopes: ["content:read"] }, globals: [{ slug: "footer", fields: [] }] }),
      tmpdir(),
      {},
    );
    expect(ids(findings)).toEqual(["mcp.ready"]);
  });

  it("warns when a collection about people shows personal data in full, until it is protected", () => {
    const orders = (fields: unknown[]) => ({ slug: "orders", audit: true, fields });
    const open = [
      { name: "email", type: "email" },
      { name: "customerName", type: "text" },
      { name: "shipping", type: "object", fields: [{ name: "address", type: "textarea" }] },
    ];
    const [finding] = checkMcp(config({ collections: [orders(open)] }), tmpdir(), {});
    expect(finding!.id).toBe("mcp.personal-data");
    expect(finding!.message).toContain("orders (customerName, shipping.address)");

    const hidden = checkMcp(config({ mcp: { enabled: true, excludeCollections: ["orders"] }, collections: [orders(open)] }), tmpdir(), {});
    expect(ids(hidden)).toEqual(["mcp.ready"]);
    const redacted = orders([
      { name: "email", type: "email" },
      { name: "customerName", type: "text", ai: { redact: true } },
    ]);
    expect(ids(checkMcp(config({ collections: [redacted] }), tmpdir(), {}))).toEqual(["mcp.ready"]);
  });

  it("looks inside blocks, shared ones included", () => {
    const checkout = {
      slug: "checkout",
      fields: [
        { name: "email", type: "email" },
        { name: "address", type: "textarea" },
      ],
    };
    const orders = { slug: "orders", audit: true, fields: [{ name: "steps", type: "blocks", blockReferences: ["checkout"] }] };
    const [finding] = checkMcp(config({ blocks: [checkout], collections: [orders] }), tmpdir(), {});
    expect(finding!.message).toContain("orders (steps.address)");
  });

  it("warns about a sign-in address written in the project's config", () => {
    const findings = checkMcp(config({ mcp: { enabled: true, signIn: { url: "https://mcp.dyrected.com" } } }), tmpdir(), {});
    expect(ids(findings)).toEqual(["mcp.sign-in-set"]);
    expect(findings[0]!.message).toContain("https://mcp.dyrected.com");
  });

  it("reminds a Cloud project with nothing that deploys", () => {
    const findings = checkMcp(config({ db: undefined }), tmpdir(), { DYRECTED_PROJECT_ID: "p1" });
    expect(ids(findings)).toEqual(["mcp.deploy-missing"]);
  });
});
