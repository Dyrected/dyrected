import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDyrectedApp } from "../app.js";
import { customVerifier, defineEndpoint, sharedSecret } from "../endpoints/define.js";
import { defineConfig } from "../index.js";
import { MockDatabaseAdapter } from "./mocks.js";

const SECRET = "fake-endpoint-secret";
const handler = async () => ({ received: true });

async function appWithLog() {
  const lines: string[] = [];
  const app = await createDyrectedApp(
    defineConfig({
      collections: [],
      globals: [],
      db: new MockDatabaseAdapter(),
      logger: { options: { enabled: true }, destination: { write: (line: string) => void lines.push(line) } },
      observability: { sampling: { successRate: 1, bodySuccessRate: 1 }, requestLogging: { logBodies: true } },
      endpoints: [
        defineEndpoint({ name: "shared", verify: sharedSecret({ header: "x-submit-secret", secret: "SUBMIT_SECRET" }), handler }),
        defineEndpoint({ name: "custom", verify: customVerifier(({ headers }) => headers["x-my-token"] === SECRET), handler }),
      ],
    }),
  );
  return { app, log: () => lines.join("") };
}

describe("request logging of custom endpoints", () => {
  beforeEach(() => {
    vi.stubEnv("SUBMIT_SECRET", SECRET);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["an accepted shared secret", "/api/webhooks/shared", { "x-submit-secret": SECRET }, 200],
    ["a mistyped shared secret", "/api/webhooks/shared", { "x-submit-secret": `${SECRET}x` }, 401],
    ["a custom verifier header", "/api/webhooks/custom", { "x-my-token": SECRET }, 200],
    ["a secret sent to a wrong URL", "/api/webhooks/nope", { "x-submit-secret": SECRET }, 404],
    ["a shared secret sent outside the webhook path", "/api/webhook/shared", { "x-submit-secret": SECRET }, 404],
    ["a proxy credential", "/api/webhooks/shared", { "proxy-authorization": SECRET }, 401],
  ] as const)("does not log %s", async (_label, url, headers, status) => {
    const { app, log } = await appWithLog();
    const response = await app.request(url, { method: "POST", headers });

    expect(response.status).toBe(status);
    expect(log()).toContain("HTTP request completed");
    expect(log()).not.toContain(SECRET);
  });

  it("does not log an endpoint body", async () => {
    const { app, log } = await appWithLog();
    await app.request("/api/webhooks/shared", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ verification_token: SECRET }),
    });

    expect(log()).not.toContain(SECRET);
  });

  it("keeps the headers that help with debugging", async () => {
    const { app, log } = await appWithLog();
    await app.request("/api/webhooks/shared", { method: "POST", headers: { "user-agent": "provider-bot" } });

    expect(log()).toContain("provider-bot");
  });
});
