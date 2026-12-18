import { createHmac } from "node:crypto";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDyrectedApp } from "../app.js";
import { InMemoryAdapter } from "../conformance/memory-adapter.js";
import { defineCollection, defineConfig, definePlugin, normalizeConfig } from "../index.js";
import {
  customVerifier,
  defineEndpoint,
  hmacSignature,
  sharedSecret,
  stripeSignature,
  verifyHmac,
  verifySharedSecret,
  verifyStripeSignature,
  createEndpointHandler,
} from "../endpoints/index.js";
import type { EndpointConfig, EndpointContext } from "../types/index.js";

const SECRET = "whsec_test_123";
const sign = (body: string, secret = SECRET, algorithm = "sha256") => createHmac(algorithm, secret).update(body).digest("hex");

afterEach(() => {
  delete process.env.WEBHOOK_SECRET;
  delete process.env.WEBHOOK_SECRET_NEXT;
});

async function setup(endpoint: Partial<EndpointConfig> & Pick<EndpointConfig, "handler">, extra: Record<string, unknown> = {}) {
  process.env.WEBHOOK_SECRET = SECRET;
  const orders = defineCollection({
    slug: "orders",
    access: {
      read: ({ user }) => user?.service === "billing",
      create: ({ user }) => user?.service === "billing",
      update: ({ user }) => user?.service === "billing",
    },
    fields: [
      { name: "reference", type: "text" },
      { name: "status", type: "text" },
    ],
  });
  const config = defineConfig({
    collections: [orders],
    db: new InMemoryAdapter() as never,
    endpoints: [
      defineEndpoint({
        name: "billing",
        verify: hmacSignature({ secret: "WEBHOOK_SECRET", header: "x-signature", algorithm: "sha256" }),
        ...endpoint,
      }),
    ],
    ...extra,
  } as never);
  const app = await createDyrectedApp(config);
  const post = (body: string, headers: Record<string, string> = {}, path = "/api/webhooks/billing") =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json", "x-signature": sign(body), ...headers },
      body,
    });
  return { app, post, config };
}

describe("verification functions", () => {
  it("accepts a matching HMAC, with a prefix, a rotated secret, and rejects everything else", () => {
    const body = '{"a":1}';
    expect(verifyHmac({ rawBody: body, signature: sign(body), secrets: [SECRET], algorithm: "sha256" })).toBe(true);
    expect(verifyHmac({ rawBody: body, signature: `sha256=${sign(body)}`, secrets: [SECRET], algorithm: "sha256", prefix: "sha256=" })).toBe(true);
    expect(verifyHmac({ rawBody: body, signature: sign(body, "next"), secrets: ["old", "next"], algorithm: "sha256" })).toBe(true);
    expect(verifyHmac({ rawBody: body, signature: sign(body, "other"), secrets: [SECRET], algorithm: "sha256" })).toBe(false);
    expect(verifyHmac({ rawBody: `${body} `, signature: sign(body), secrets: [SECRET], algorithm: "sha256" })).toBe(false);
    expect(verifyHmac({ rawBody: body, signature: undefined, secrets: [SECRET], algorithm: "sha256" })).toBe(false);
    expect(verifyHmac({ rawBody: body, signature: sign(body), secrets: [], algorithm: "sha256" })).toBe(false);
    expect(verifyHmac({ rawBody: body, signature: "not hex", secrets: [SECRET], algorithm: "sha256" })).toBe(false);
  });

  it("checks Stripe's timestamp window", () => {
    const body = '{"id":"evt_1"}';
    const now = 1_700_000_000_000;
    const t = Math.floor(now / 1000);
    const header = (ts: number) => `t=${ts},v1=${createHmac("sha256", SECRET).update(`${ts}.${body}`).digest("hex")}`;
    expect(verifyStripeSignature({ rawBody: body, header: header(t), secrets: [SECRET], now })).toBe(true);
    expect(verifyStripeSignature({ rawBody: body, header: header(t - 600), secrets: [SECRET], now })).toBe(false);
    expect(verifyStripeSignature({ rawBody: body, header: header(t - 600), secrets: [SECRET], now, toleranceSeconds: 900 })).toBe(true);
    expect(verifyStripeSignature({ rawBody: body, header: "t=abc,v1=00", secrets: [SECRET], now })).toBe(false);
    expect(verifyStripeSignature({ rawBody: body, header: undefined, secrets: [SECRET], now })).toBe(false);
  });

  it("compares shared secrets", () => {
    expect(verifySharedSecret("abc", ["abc"])).toBe(true);
    expect(verifySharedSecret("abc", ["x", "abc"])).toBe(true);
    expect(verifySharedSecret("abcd", ["abc"])).toBe(false);
    expect(verifySharedSecret(undefined, ["abc"])).toBe(false);
  });
});

describe("defineEndpoint", () => {
  const handler = () => undefined;

  it("refuses a secret value where a secret name belongs", () => {
    expect(() =>
      defineEndpoint({ name: "x", verify: hmacSignature({ secret: "sk_live_abc123", header: "h", algorithm: "sha256" }), handler }),
    ).toThrow(/does not look like a secret name/);
  });

  it("refuses a bad name, a missing verify, and a body limit above the ceiling", () => {
    expect(() => defineEndpoint({ name: "Bad Name", verify: "none", handler })).toThrow(/not valid/);
    expect(() => defineEndpoint({ name: "x", handler } as never)).toThrow(/needs `verify`/);
    expect(() => defineEndpoint({ name: "x", verify: "none", maxBodyBytes: 10 * 1024 * 1024, handler })).toThrow(/maxBodyBytes/);
  });

  it("needs a header or a query parameter for a shared secret", () => {
    expect(() => sharedSecret({ secret: "S" })).toThrow(/header.*query/);
  });
});

describe("the endpoint pipeline", () => {
  it("answers 404 for an unknown endpoint and 405 for a method it does not allow", async () => {
    const { app, post } = await setup({ handler: () => ({ ok: true }) });
    expect((await post("{}", {}, "/api/webhooks/nope")).status).toBe(404);
    const res = await app.request("/api/webhooks/billing", { method: "GET" });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
  });

  it("runs the handler for a valid signature and rejects a missing or wrong one with the same answer", async () => {
    const handler = vi.fn(() => ({ received: true }));
    const { post } = await setup({ handler });
    const body = '{"event":"charge.success"}';

    const ok = await post(body);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ received: true });
    expect(handler).toHaveBeenCalledTimes(1);

    const wrong = await post(body, { "x-signature": sign(body, "wrong") });
    const missing = await post(body, { "x-signature": "" });
    expect(wrong.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(await wrong.text()).toBe(await missing.text());
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("verifies the exact bytes received, not re-serialised JSON", async () => {
    const seen: string[] = [];
    const { post } = await setup({ handler: ({ rawBody }) => void seen.push(rawBody) });
    const body = '{ "event" :   "charge.success" ,\n "n": 1.0 }';
    expect((await post(body)).status).toBe(204);
    expect(seen).toEqual([body]);
    // The same data written differently is a different signature.
    expect((await post(JSON.stringify(JSON.parse(body)), { "x-signature": sign(body) })).status).toBe(401);
  });

  it("hands the handler parsed JSON, form fields, and rawBody when the JSON is bad", async () => {
    const seen: EndpointContext[] = [];
    const { post } = await setup({ handler: (ctx) => void seen.push(ctx) });
    await post('{"a":1}');
    await post("a=1&b=two", { "content-type": "application/x-www-form-urlencoded", "x-signature": sign("a=1&b=two") });
    await post("{not json", { "x-signature": sign("{not json") });
    expect(seen.map((ctx) => ctx.body)).toEqual([{ a: 1 }, { a: "1", b: "two" }, undefined]);
    expect(seen[2]!.rawBody).toBe("{not json");
    expect(seen[0]!.verified).toEqual({ by: "hmac" });
  });

  it("never shows the handler a cookie or an authorization header", async () => {
    let headers: Record<string, string> = {};
    const { post } = await setup({ handler: (ctx) => void (headers = ctx.headers) });
    await post("{}", { cookie: "session=1", authorization: "Bearer abc", "x-other": "kept" });
    expect(headers.cookie).toBeUndefined();
    expect(headers.authorization).toBeUndefined();
    expect(headers["x-other"]).toBe("kept");
  });

  it("maps what a handler returns to a response", async () => {
    const results: unknown[] = [
      { a: 1 },
      [1, 2],
      undefined,
      new Response("teapot", { status: 418, headers: { "x-extra": "1", connection: "close" } }),
      { status: 202, headers: { "x-id": "7" }, body: { queued: true } },
    ];
    let next = 0;
    const { post } = await setup({ handler: () => results[next++] as never });

    const first = await post("{}");
    expect([first.status, await first.json()]).toEqual([200, { a: 1 }]);
    const second = await post("{}");
    expect([second.status, await second.json()]).toEqual([200, [1, 2]]);
    expect((await post("{}")).status).toBe(204);
    const third = await post("{}");
    expect([third.status, await third.text(), third.headers.get("x-extra"), third.headers.get("connection")]).toEqual([418, "teapot", "1", null]);
    const fourth = await post("{}");
    expect([fourth.status, fourth.headers.get("x-id"), await fourth.json()]).toEqual([202, "7", { queued: true }]);
  });

  it("answers a thrown error with its status, and hides the details of any other error", async () => {
    let mode = "status";
    const { post } = await setup({
      handler: () => {
        if (mode === "status") throw Object.assign(new Error("Order not found"), { statusCode: 404 });
        throw new Error("database password is hunter2");
      },
    });
    const known = await post("{}");
    expect([known.status, await known.json()]).toEqual([404, { error: true, message: "Order not found" }]);
    mode = "other";
    const unknown = await post("{}");
    expect(unknown.status).toBe(500);
    expect(await unknown.text()).not.toContain("hunter2");
  });

  it("cuts a body off at the limit and refuses binary content", async () => {
    const { post } = await setup({ handler: () => ({ ok: true }), maxBodyBytes: 20 });
    const big = JSON.stringify({ pad: "x".repeat(50) });
    expect((await post(big, { "x-signature": sign(big) })).status).toBe(413);
    const small = '{"a":1}';
    expect((await post(small)).status).toBe(200);
    expect((await post(small, { "content-type": "multipart/form-data; boundary=x" })).status).toBe(415);
    expect((await post(small, { "content-type": "application/octet-stream" })).status).toBe(415);
  });

  it("sends no CORS headers and ignores a bearer token for identity", async () => {
    const { post } = await setup({ handler: () => ({ ok: true }) });
    const res = await post("{}", { origin: "https://evil.example", authorization: "Bearer anything" });
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("accepts a rotated secret", async () => {
    const { post } = await setup({
      verify: hmacSignature({ secret: ["WEBHOOK_SECRET", "WEBHOOK_SECRET_NEXT"], header: "x-signature", algorithm: "sha256" }),
      handler: () => ({ ok: true }),
    });
    process.env.WEBHOOK_SECRET_NEXT = "next-secret";
    const body = "{}";
    expect((await post(body, { "x-signature": sign(body, "next-secret") })).status).toBe(200);
    expect((await post(body, { "x-signature": sign(body, "old-secret") })).status).toBe(401);
  });

  it("rejects when none of the secrets is set, instead of accepting an empty one", async () => {
    const { post } = await setup({ handler: () => ({ ok: true }) });
    delete process.env.WEBHOOK_SECRET;
    expect((await post("{}", { "x-signature": sign("{}", "") })).status).toBe(401);
  });

  it("looks secrets up in config.secrets before the environment", async () => {
    const resolve = vi.fn(async (name: string) => (name === "WEBHOOK_SECRET" ? "from-store" : undefined));
    const { post } = await setup({ handler: () => ({ ok: true }) }, { secrets: { resolve } });
    expect((await post("{}", { "x-signature": sign("{}", "from-store") })).status).toBe(200);
    expect(resolve).toHaveBeenCalledWith("WEBHOOK_SECRET");
  });

  it("verifies with a shared secret in a header or a query parameter, and with a custom verifier", async () => {
    const header = await setup({ verify: sharedSecret({ secret: "WEBHOOK_SECRET", header: "x-token" }), handler: () => ({ ok: true }) });
    expect((await header.post("{}", { "x-token": SECRET })).status).toBe(200);
    expect((await header.post("{}", { "x-token": "nope" })).status).toBe(401);

    const query = await setup({ verify: sharedSecret({ secret: "WEBHOOK_SECRET", query: "token" }), handler: () => ({ ok: true }) });
    expect((await query.post("{}", {}, `/api/webhooks/billing?token=${SECRET}`)).status).toBe(200);
    expect((await query.post("{}", {}, "/api/webhooks/billing?token=nope")).status).toBe(401);

    const custom = await setup({
      verify: customVerifier(({ headers }) => headers["x-ok"] === "yes"),
      handler: () => ({ ok: true }),
    });
    expect((await custom.post("{}", { "x-ok": "yes" })).status).toBe(200);
    expect((await custom.post("{}", { "x-ok": "no" })).status).toBe(401);
  });

  it("verifies Stripe's header", async () => {
    const body = '{"id":"evt_1"}';
    const { post } = await setup({ verify: stripeSignature({ secret: "WEBHOOK_SECRET" }), handler: () => ({ ok: true }) });
    const t = Math.floor(Date.now() / 1000);
    const header = (ts: number) => `t=${ts},v1=${createHmac("sha256", SECRET).update(`${ts}.${body}`).digest("hex")}`;
    expect((await post(body, { "stripe-signature": header(t) })).status).toBe(200);
    expect((await post(body, { "stripe-signature": header(t - 3600) })).status).toBe(401);
  });

  it("lets `verify: \"none\"` through, with a tighter limit per caller", async () => {
    const { post } = await setup({ verify: "none", handler: () => ({ ok: true }) });
    const statuses: number[] = [];
    for (let i = 0; i < 22; i += 1) statuses.push((await post("{}", { "x-signature": "" })).status);
    expect(statuses.slice(0, 20).every((status) => status === 200)).toBe(true);
    expect(statuses.slice(20)).toEqual([429, 429]);
  });

  it("slows a caller that keeps failing verification", async () => {
    const { post } = await setup({ handler: () => ({ ok: true }) });
    const statuses: number[] = [];
    for (let i = 0; i < 32; i += 1) statuses.push((await post("{}", { "x-signature": "bad" })).status);
    expect(statuses.slice(0, 30).every((status) => status === 401)).toBe(true);
    expect(statuses[31]).toBe(429);
    // The limit follows the address, so a valid call from the same place waits too.
    expect((await post("{}")).status).toBe(429);
  });

  it("only accepts listed addresses when allowIps is set", async () => {
    const { post } = await setup({ allowIps: ["203.0.113.9"], handler: () => ({ ok: true }) });
    expect((await post("{}")).status).toBe(401);
  });
});

describe("repeat deliveries", () => {
  it("runs the handler once and gives a repeat the first answer", async () => {
    const handler = vi.fn(() => ({ received: true, n: handlerCalls++ }));
    let handlerCalls = 0;
    const { post } = await setup({ idempotencyKey: ({ body }) => (body as { id?: string })?.id, handler });
    const first = await post('{"id":"evt_1"}');
    const again = await post('{"id":"evt_1"}');
    const other = await post('{"id":"evt_2"}');
    expect(handler).toHaveBeenCalledTimes(2);
    expect(await first.json()).toEqual({ received: true, n: 0 });
    expect(await again.json()).toEqual({ received: true, n: 0 });
    expect(await other.json()).toEqual({ received: true, n: 1 });
  });

  it("asks a concurrent duplicate to come back instead of running twice", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const handler = vi.fn(async () => {
      await gate;
      return { done: true };
    });
    const { post } = await setup({ idempotencyKey: () => "same", handler });
    const first = post("{}");
    await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
    const second = await post("{}");
    expect(second.status).toBe(409);
    expect(second.headers.get("retry-after")).toBe("2");
    release();
    expect((await first).status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(1);
    // Once the first finished, a repeat gets its answer.
    expect(await (await post("{}")).json()).toEqual({ done: true });
  });

  it("forgets a delivery whose handler threw, so the provider's retry runs again", async () => {
    let fail = true;
    const handler = vi.fn(() => {
      if (fail) throw new Error("try later");
      return { ok: true };
    });
    const { post } = await setup({ idempotencyKey: () => "evt", handler });
    expect((await post("{}")).status).toBe(500);
    fail = false;
    expect((await post("{}")).status).toBe(200);
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe("what a handler may do", () => {
  it("acts as the endpoint's service actor, so a collection can allow it by name", async () => {
    const { post, config } = await setup({
      handler: async ({ server }) => {
        await server.collection("orders").create({ reference: "r1", status: "paid" });
        return (await server.collection("orders").find({})).docs.map((doc) => (doc as { reference?: string }).reference);
      },
    });
    const res = await post("{}");
    expect(await res.json()).toEqual(["r1"]);
    // The same collection refuses everyone else.
    const { createServerClient } = await import("../server-client.js");
    await expect((createServerClient(config as never) as any).collection("orders").find({})).rejects.toMatchObject({ statusCode: 403 });
  });

  it("runs access rules for the actor, and lets a call skip them on purpose", async () => {
    const secret = defineCollection({ slug: "vault", access: { read: () => false, create: () => false }, fields: [{ name: "v", type: "text" }] });
    process.env.WEBHOOK_SECRET = SECRET;
    const logs: unknown[] = [];
    const config = normalizeConfig(
      defineConfig({
        collections: [secret],
        db: new InMemoryAdapter() as never,
        endpoints: [
          defineEndpoint({
            name: "vault",
            verify: hmacSignature({ secret: "WEBHOOK_SECRET", header: "x-signature", algorithm: "sha256" }),
            async handler({ server, body }) {
              const elevated = (body as { elevate?: boolean }).elevate;
              await server.collection("vault").create({ v: "x" }, elevated ? { overrideAccess: true } : undefined);
              return { ok: true };
            },
          }),
        ],
      } as never) as never,
    );
    await config.db!.sync?.(config.collections, config.globals);
    const logger = { debug() {}, warn() {}, error() {}, info: (entry: unknown) => void logs.push(entry) };
    const app = new Hono();
    app.all("/api/webhooks/*", createEndpointHandler(config, { logger }));
    const call = (body: string) =>
      app.request("/api/webhooks/vault", { method: "POST", headers: { "content-type": "application/json", "x-signature": sign(body) }, body });

    expect((await call('{"elevate":false}')).status).toBe(403);
    expect((await call('{"elevate":true}')).status).toBe(200);
    const delivery = logs.filter((entry) => (entry as { outcome?: string }).outcome === "ok") as Array<{ elevated: boolean; bodySha256: string }>;
    expect(delivery).toHaveLength(1);
    expect(delivery[0]!.elevated).toBe(true);
    // The log holds a hash of the body, never the body.
    expect(JSON.stringify(logs)).not.toContain('\"elevate\"');
    expect(delivery[0]!.bodySha256).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("plugins", () => {
  it("serves a plugin's endpoint under its name and refuses one outside it", async () => {
    process.env.WEBHOOK_SECRET = SECRET;
    const good = definePlugin(() => ({
      name: "paystack",
      pluginApi: 1,
      config: (cfg, ctx) =>
        ctx.compose(
          cfg,
          ctx.addEndpoint(
            defineEndpoint({
              name: "paystack/charges",
              verify: hmacSignature({ secret: "WEBHOOK_SECRET", header: "x-signature", algorithm: "sha256" }),
              handler: () => ({ from: "plugin" }),
            }),
          ),
        ),
    }));
    const app = await createDyrectedApp(
      defineConfig({ collections: [], db: new InMemoryAdapter() as never, plugins: [good({})] } as never),
    );
    const res = await app.request("/api/webhooks/paystack/charges", {
      method: "POST",
      headers: { "x-signature": sign("{}"), "content-type": "application/json" },
      body: "{}",
    });
    expect(await res.json()).toEqual({ from: "plugin" });

    const bad = definePlugin(() => ({
      name: "sloppy",
      pluginApi: 1,
      config: (cfg, ctx) =>
        ctx.compose(cfg, ctx.addEndpoint(defineEndpoint({ name: "other", verify: "none", handler: () => undefined }))),
    }));
    expect(() => defineConfig({ collections: [], plugins: [bad({})] } as never)).toThrow(/must start with "sloppy\/"/);
  });
});

describe("testEndpoint", () => {
  const build = (verify: EndpointConfig["verify"]) =>
    normalizeConfig(
      defineConfig({
        collections: [],
        db: new InMemoryAdapter() as never,
        endpoints: [defineEndpoint({ name: "hook", verify, handler: ({ body }) => ({ got: body }) })],
      } as never) as never,
    );

  it("signs for each kind of verifier and runs the whole pipeline", async () => {
    const { testEndpoint } = await import("../testing.js");
    const secrets = { SIGNING_KEY: "k" };
    const kinds: EndpointConfig["verify"][] = [
      hmacSignature({ secret: "SIGNING_KEY", header: "x-sig", algorithm: "sha512", encoding: "base64", prefix: "v0=" }),
      stripeSignature({ secret: "SIGNING_KEY" }),
      sharedSecret({ secret: "SIGNING_KEY", header: "x-token" }),
      sharedSecret({ secret: "SIGNING_KEY", query: "token" }),
    ];
    for (const verify of kinds) {
      const config = build(verify);
      const ok = await testEndpoint(config, "hook", { body: { a: 1 }, secrets });
      expect([typeof verify === "object" ? verify.type : verify, ok.status, await ok.json()]).toEqual([
        typeof verify === "object" ? verify.type : verify,
        200,
        { got: { a: 1 } },
      ]);
      expect((await testEndpoint(config, "hook", { body: { a: 1 }, secrets, badSignature: true })).status).toBe(401);
    }
  });

  it("explains a missing secret and an unknown endpoint", async () => {
    const { testEndpoint } = await import("../testing.js");
    const config = build(hmacSignature({ secret: "SIGNING_KEY", header: "x-sig", algorithm: "sha256" }));
    await expect(testEndpoint(config, "hook", { body: {} })).rejects.toThrow(/secret "SIGNING_KEY"/);
    await expect(testEndpoint(config, "nope")).rejects.toThrow(/no endpoint named "nope"/);
  });
});
