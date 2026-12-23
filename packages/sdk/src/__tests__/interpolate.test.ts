import { describe, expect, it, vi } from "vitest";
import { createClient, interpolateTemplate } from "../index.js";

function setup() {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ docs: [{ id: "1" }], id: "1" }), { status: 200 }));
  const client = createClient({ baseUrl: "https://cms.test", fetch: fetch as unknown as typeof globalThis.fetch });
  const lastUrl = () => String((fetch.mock.calls.at(-1) as unknown[])[0]);
  return { client, lastUrl };
}

describe("interpolate", () => {
  it("is sent by every read that accepts it", async () => {
    const { client, lastUrl } = setup();
    const reads = [
      () => client.collection("faqs").find({ interpolate: true }).exec(),
      () => client.collection("faqs").find().interpolate().exec(),
      () => client.collection("faqs").findOne("1", { interpolate: true }),
      () => client.global("pricing").get({ interpolate: true }),
    ];
    for (const read of reads) {
      await read();
      expect(lastUrl()).toContain("interpolate=true");
    }
  });

  it("is left out unless asked for", async () => {
    const { client, lastUrl } = setup();
    await client.collection("faqs").findOne("1");
    expect(lastUrl()).not.toContain("interpolate");
  });

  it("can be done on the client", () => {
    expect(interpolateTemplate("Pro is {{ pricing.pro }}.", { globals: { pricing: { pro: "$99" } } })).toBe(
      "Pro is $99.",
    );
  });
});

describe("interpolatePreview", () => {
  it("posts the draft to be filled", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ data: { q: "$99" } }), { status: 200 }));
    const client = createClient({ baseUrl: "https://cms.test", fetch: fetch as unknown as typeof globalThis.fetch });
    const result = await client.interpolatePreview({ collectionSlug: "faqs", data: { q: "{{ pricing.pro }}" } });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect([url, init.method, JSON.parse(String(init.body))]).toEqual([
      "https://cms.test/api/preview-interpolate",
      "POST",
      { collectionSlug: "faqs", data: { q: "{{ pricing.pro }}" } },
    ]);
    expect(result.data).toEqual({ q: "$99" });
  });
});
