import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "../index.js";

const failing = () => Promise.reject(new TypeError("Failed to fetch"));
const client = () => createClient({ baseUrl: "https://cms.example.com", fetch: failing as unknown as typeof fetch });

describe("a request that never gets an answer", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("names the address and the CORS setting in a browser on another origin", async () => {
    vi.stubGlobal("window", { location: { origin: "http://localhost:3000", href: "http://localhost:3000/admin" } });
    await expect(client().getSchemas()).rejects.toThrow(/cms\.example\.com.*localhost:3000.*cors\.origins/s);
  });

  it("is left alone on a server", async () => {
    await expect(client().getSchemas()).rejects.toThrow(/^Failed to fetch$/);
  });
});
