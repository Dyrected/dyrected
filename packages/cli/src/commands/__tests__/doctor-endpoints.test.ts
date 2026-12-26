import { describe, expect, it } from "vitest";
import { describeEndpoints } from "../doctor.js";

const signed = { type: "hmac", secret: "KEY", header: "x-sig", algorithm: "sha256" };

describe("describeEndpoints", () => {
  it("says nothing for a config without endpoints", () => {
    expect(describeEndpoints({})).toEqual([]);
  });

  it("passes a signed endpoint that does not write, or that sets an idempotency key", () => {
    const report = describeEndpoints({
      endpoints: [
        { name: "read-only", verify: signed, handler: async ({ db }: any) => db.find({}) },
        { name: "writes", verify: signed, idempotencyKey: () => "k", handler: async ({ server }: any) => server.collection("a").create({}) },
      ],
    });
    expect(report).toEqual([expect.objectContaining({ level: "pass", message: "2 endpoints checked." })]);
  });

  it("warns about verify none, writes without an idempotency key, overrideAccess and duplicate names", () => {
    const report = describeEndpoints({
      endpoints: [
        { name: "open", verify: "none", handler: () => undefined },
        { name: "writes", verify: signed, handler: async ({ server }: any) => server.collection("a").update("1", {}) },
        { name: "elevated", verify: signed, idempotencyKey: () => "k", handler: async ({ server }: any) => server.collection("a").find({}, { overrideAccess: true }) },
        { name: "open", verify: signed, handler: () => undefined },
      ],
    });
    const text = report.map((finding) => finding.message).join("\n");
    expect(report.every((finding) => finding.level === "warning" && finding.fix)).toBe(true);
    expect(text).toContain('/api/webhooks/open has verify: "none"');
    expect(text).toContain("/api/webhooks/writes writes content but sets no idempotencyKey");
    expect(text).toContain("/api/webhooks/elevated uses overrideAccess: true");
    expect(text).toContain('Two endpoints are named "open"');
  });
});
