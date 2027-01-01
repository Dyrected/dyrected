import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveSecretValue, secretRef } from "../plugins/secrets.js";

describe("secretRef()", () => {
  afterEach(() => vi.unstubAllEnvs());

  const resolve = (provider?: Parameters<typeof resolveSecretValue>[1]) =>
    resolveSecretValue(secretRef("RESEND_API_KEY"), provider, "notifications");

  it("reads the environment when the config has no secrets provider", async () => {
    vi.stubEnv("RESEND_API_KEY", "from-env");
    expect(await resolve()).toBe("from-env");
  });

  it("asks the provider first, then the environment", async () => {
    vi.stubEnv("RESEND_API_KEY", "from-env");
    expect(await resolve({ resolve: async () => "from-provider" })).toBe("from-provider");
    expect(await resolve({ resolve: async () => undefined })).toBe("from-env");
  });

  it("says how to set a secret that is nowhere", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    await expect(resolve()).rejects.toThrow("dyrected secrets set RESEND_API_KEY");
  });
});
