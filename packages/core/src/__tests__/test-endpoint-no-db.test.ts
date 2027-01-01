import { describe, expect, it } from "vitest";
import { defineConfig, defineEndpoint, sharedSecret } from "../index.js";
import { InMemoryAdapter, testEndpoint } from "../testing.js";

const hook = defineEndpoint({
  name: "hook",
  verify: sharedSecret({ secret: "HOOK_SECRET", header: "x-hook-secret" }),
  idempotencyKey: () => "same",
  handler: async () => ({ received: true }),
});

describe("testEndpoint without a database", () => {
  it("runs a config that has no db, as a Cloud one does not", async () => {
    const config = defineConfig({ collections: [], globals: [], endpoints: [hook] });
    const res = await testEndpoint(config, "hook", { secrets: { HOOK_SECRET: "s" } });
    expect(res.status).toBe(200);
  });

  it("answers a repeat from memory when both calls share a database", async () => {
    let runs = 0;
    const counted = { ...hook, handler: async () => ({ run: ++runs }) };
    const config = { ...defineConfig({ collections: [], globals: [], endpoints: [counted] }), db: new InMemoryAdapter() };
    await testEndpoint(config, "hook", { secrets: { HOOK_SECRET: "s" } });
    await testEndpoint(config, "hook", { secrets: { HOOK_SECRET: "s" } });
    expect(runs).toBe(1);
  });
});
