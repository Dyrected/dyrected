import { beforeEach, describe, expect, it, vi } from "vitest";
import { DyrectedClient } from "../index.js";

describe("DyrectedClient global writes", () => {
  let client: DyrectedClient;
  const mockFetch = vi.fn();

  beforeEach(() => {
    mockFetch.mockReset();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ siteName: "Acme", logo: "new.png" }),
    });
    client = new DyrectedClient({
      baseUrl: "http://api.test",
      fetch: mockFetch as any,
    });
  });

  it("updateGlobal sends PATCH with only the fields to change", async () => {
    const result = await client.updateGlobal("settings", { logo: "new.png" });

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("http://api.test/api/globals/settings");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({ logo: "new.png" });
    expect(result).toEqual({ siteName: "Acme", logo: "new.png" });
  });

  it("replaceGlobal sends PUT with the whole document", async () => {
    await client.replaceGlobal("settings", { siteName: "Acme" });

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("http://api.test/api/globals/settings");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ siteName: "Acme" });
  });

  it("seeds an empty global through the seed route", async () => {
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({}) })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ message: "Seed successful" }) });

    const result = await client.getGlobal("settings", {
      initialData: { siteName: "Starter" },
    });

    expect(result).toEqual({ siteName: "Starter" });
    const [seedUrl, seedInit] = mockFetch.mock.calls[1];
    expect(seedUrl).toBe("http://api.test/api/globals/settings/seed");
    expect(seedInit.method).toBe("POST");
    expect(JSON.parse(seedInit.body)).toEqual({ data: { siteName: "Starter" } });
  });
});
