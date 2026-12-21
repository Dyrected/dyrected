// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicForm } from "../../src/shared/types.js";
import { FormBlock } from "../../src/client/react/index.js";

const allFieldsForm: PublicForm = {
  slug: "full-form",
  name: "Full form",
  description: "Tell us everything.",
  submitLabel: "Send now",
  successMessage: "All saved!",
  fields: [
    { name: "fullName", label: "Full name", type: "text", required: true, placeholder: "Ada" },
    { name: "bio", label: "Bio", type: "text", multiline: true },
    { name: "email", label: "Email", type: "email", required: true },
    { name: "phone", label: "Phone", type: "phone" },
    { name: "date", label: "Start date", type: "date" },
    { name: "topic", label: "Topic", type: "select", options: [{ label: "Sales", value: "sales" }] },
    { name: "agree", label: "I agree", type: "checkbox", required: true },
    { name: "cv", label: "CV", type: "file", accept: "application/pdf" },
    { name: "source", label: "Source", type: "hidden", defaultValue: "landing" },
  ],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("React FormBlock", () => {
  it("renders all 8 field types, validates client-side, and submits with an idempotency key", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, message: "All saved!" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const onSuccess = vi.fn();

    render(<FormBlock form={allFieldsForm} showHeader onSuccess={onSuccess} />);

    expect(screen.getByText("Full form")).toBeTruthy();
    expect(screen.getByLabelText(/Full name/)).toBeTruthy();
    expect(screen.getByLabelText("Bio").tagName).toBe("TEXTAREA");
    expect(screen.getByLabelText(/Email/)).toBeTruthy();
    expect(screen.getByLabelText("Phone")).toBeTruthy();
    expect(screen.getByLabelText("Start date")).toBeTruthy();
    expect(screen.getByLabelText("Topic").tagName).toBe("SELECT");
    expect(screen.getByLabelText(/I agree/)).toBeTruthy();
    expect(screen.getByLabelText("CV")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Send now" }));
    expect(await screen.findByText(/Full name is required/)).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "Ada Lovelace" } });
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: "ada@example.com" } });
    fireEvent.click(screen.getByLabelText(/I agree/));
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: "sales" } });
    fireEvent.click(screen.getByRole("button", { name: "Send now" }));

    expect(await screen.findByText("All saved!")).toBeTruthy();
    expect(onSuccess).toHaveBeenCalledTimes(1);
    const sent = JSON.parse(String(fetchSpy.mock.calls[0]![1]!.body));
    expect(sent.form).toBe("full-form");
    expect(sent.key).toBeTruthy();
    expect(sent.values).toMatchObject({
      fullName: "Ada Lovelace",
      email: "ada@example.com",
      topic: "sales",
      agree: true,
      source: "landing",
    });
  });

  it("loads a form by formId slug and supports custom captcha renderers", async () => {
    const captchaForm: PublicForm = {
      slug: "contact",
      name: "Contact",
      submitLabel: "Send",
      successMessage: "Sent!",
      captcha: { provider: "custom-pow", siteKey: "pk_123" },
      fields: [{ name: "email", label: "Email", type: "email", required: true }],
    };
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, message: "Sent!" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    render(
      <FormBlock
        formId="contact"
        loadForm={async (slug) => (slug === "contact" ? captchaForm : null)}
        renderCaptcha={({ onToken }) => (
          <button type="button" onClick={() => onToken("solved-token")}>
            Solve check
          </button>
        )}
      />,
    );

    expect(await screen.findByLabelText(/Email/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: "a@b.co" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText(/complete the verification check/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Solve check" }));
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Sent!")).toBeTruthy();
    expect(JSON.parse(String(fetchSpy.mock.calls[0]![1]!.body)).captchaToken).toBe("solved-token");
  });

  it("shows server-side field errors when rejected", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ ok: false, code: "invalid", message: "Check your answers.", fields: { email: "Bad domain." } }),
        { status: 422, headers: { "content-type": "application/json" } },
      ),
    );
    const onError = vi.fn();

    render(<FormBlock form={{ ...allFieldsForm, fields: [{ name: "email", label: "Email", type: "email", required: true }] }} onError={onError} />);
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: "a@b.co" } });
    fireEvent.click(screen.getByRole("button", { name: "Send now" }));

    expect(await screen.findByText("Bad domain.")).toBeTruthy();
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
  });

  it("accepts a raw populated form document directly from a page query", async () => {
    const rawDoc = {
      id: "form_1",
      slug: "quote",
      name: "Request quote",
      captcha: true,
      captchaWidget: { provider: "custom", siteKey: "pk" },
      fields: [{ name: "email", label: "Email", type: "email", required: true }],
    };
    render(
      <FormBlock
        form={rawDoc}
        renderCaptcha={({ captcha }) => <span>Widget: {captcha.provider}</span>}
      />,
    );
    expect(screen.getByText("Widget: custom")).toBeTruthy();
    expect(screen.getByLabelText(/Email/)).toBeTruthy();
  });

  it("falls back to loading by document ID when depth is 0", async () => {
    const { loadForm } = await import("../../src/client/index.js");
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("where%5Bslug%5D")) {
        return new Response(JSON.stringify({ docs: [] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(
        JSON.stringify({ id: "form_9", slug: "newsletter", name: "Newsletter", fields: [{ name: "email", label: "Email", type: "email" }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    const loaded = await loadForm("form_9", { apiBase: "/dyrected", fetch: fetchMock as typeof fetch });
    expect(loaded?.slug).toBe("newsletter");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
