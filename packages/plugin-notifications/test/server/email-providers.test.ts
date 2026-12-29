import { secretRef } from "@dyrected/core";
import { testPlugin } from "@dyrected/core/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sendEmailChannel, sendSeamailer, sendSes } from "../../src/server/channels/email.js";
import { fetchWithTimeout } from "../../src/server/channels/message.js";
import { notificationsPlugin } from "../../src/server/index.js";

const BASE_MESSAGE = {
  id: "msg_1",
  channel: "email" as const,
  to: "user@example.com",
  subject: "Hello",
  body: "<p>Welcome!</p>",
  format: "html" as const,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Seamailer email provider", () => {
  it("POSTs to Seamailer transactional endpoint with Bearer auth and textPart/htmlPart", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));

    await sendSeamailer(BASE_MESSAGE, { from: "Acme <hello@acme.com>" }, "sm_test_key");

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("https://api.seamailer.app/v1.0/connect/v1.0/email/send");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer sm_test_key");
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({
      from: "Acme <hello@acme.com>",
      to: [{ email: "user@example.com" }],
      subject: "Hello",
      textPart: "Welcome!",
      htmlPart: "<p>Welcome!</p>",
    });
  });

  it("dispatches via sendEmailChannel when provider is seamailer", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    await sendEmailChannel(BASE_MESSAGE, { from: "a@b.co", provider: "seamailer", apiKey: "k" }, "k");
    expect(fetchSpy.mock.calls[0]?.[0]).toBe("https://api.seamailer.app/v1.0/connect/v1.0/email/send");
  });
});

describe("AWS SES v2 email provider", () => {
  it("signs outbound email request with Web Crypto AWS4-HMAC-SHA256", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));

    await sendSes(
      BASE_MESSAGE,
      { from: "Acme <hello@acme.com>" },
      { region: "eu-west-1", accessKeyId: "AKIAEXAMPLE" },
      "secret-example",
      "token-example",
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("https://email.eu-west-1.amazonaws.com/v2/email/outbound-emails");
    const headers = init?.headers as Record<string, string>;
    expect(headers.Authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE\/\d{8}\/eu-west-1\/ses\/aws4_request, SignedHeaders=content-type;host;x-amz-date;x-amz-security-token, Signature=[0-9a-f]{64}$/);
    expect(headers["X-Amz-Security-Token"]).toBe("token-example");
    const payload = JSON.parse(String(init?.body));
    expect(payload.FromEmailAddress).toBe("Acme <hello@acme.com>");
    expect(payload.Destination.ToAddresses).toEqual(["user@example.com"]);
    expect(payload.Content.Simple.Subject.Data).toBe("Hello");
    expect(payload.Content.Simple.Body.Text.Data).toBe("Welcome!");
    expect(payload.Content.Simple.Body.Html.Data).toBe("<p>Welcome!</p>");
  });
});

describe("email provider permissions & validation", () => {
  it("declares Seamailer and AWS SES egress hosts and secrets", () => {
    const seamailer = notificationsPlugin({
      manageInAdmin: false,
      email: { from: "a@b.co", provider: "seamailer", apiKey: secretRef("SEAMAILER_KEY") },
    });
    expect(seamailer.permissions?.egress).toEqual(["api.seamailer.app"]);
    expect(seamailer.permissions?.secrets).toEqual(["SEAMAILER_KEY"]);

    const ses = notificationsPlugin({
      manageInAdmin: false,
      email: {
        from: "a@b.co",
        ses: {
          region: "us-east-1",
          accessKeyId: "AKIA123",
          secretAccessKey: secretRef("AWS_SECRET"),
          sessionToken: secretRef("AWS_TOKEN"),
        },
      },
    });
    expect(ses.permissions?.egress).toEqual(["email.us-east-1.amazonaws.com"]);
    expect(ses.permissions?.secrets).toEqual(["AWS_SECRET", "AWS_TOKEN"]);
  });

  it("validates required SES fields and rejects multiple providers", () => {
    const build = (email: unknown) => () =>
      testPlugin(() => notificationsPlugin({ manageInAdmin: false, email: email as any }), { collections: [] });

    expect(build({ from: "a@b.co", ses: { region: "", accessKeyId: "k", secretAccessKey: "s" } })).toThrow(/ses\.region/);
    expect(build({ from: "a@b.co", ses: { region: "us-east-1", accessKeyId: " ", secretAccessKey: "s" } })).toThrow(/ses\.accessKeyId/);
    expect(build({ from: "a@b.co", ses: { region: "us-east-1", accessKeyId: "k" } })).toThrow(/ses\.secretAccessKey/);
    expect(build({ from: "a@b.co", apiKey: "k", ses: { region: "us-east-1", accessKeyId: "k", secretAccessKey: "s" } })).toThrow(/more than one provider/);
  });
});

describe("fetchWithTimeout", () => {
  it("attaches an AbortSignal timeout when available", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("ok", { status: 200 }));
    await fetchWithTimeout("https://api.resend.com/emails", { method: "POST" }, 5_000);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]?.[1]?.signal).toBeDefined();
  });

  it("rejects with a clear error when a hung provider times out without AbortSignal.timeout", async () => {
    const origTimeout = AbortSignal.timeout;
    vi.stubGlobal("AbortSignal", { ...AbortSignal, timeout: undefined });
    vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => {}));
    try {
      await expect(fetchWithTimeout("https://api.resend.com/emails", { method: "POST" }, 20)).rejects.toThrow("timed out after 20ms");
    } finally {
      vi.stubGlobal("AbortSignal", { ...AbortSignal, timeout: origTimeout });
    }
  });
});
