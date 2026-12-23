// @vitest-environment jsdom
import { createApp, h, nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicForm } from "../../src/shared/types.js";
import { FormBlock } from "../../src/client/vue/index.js";

const contactForm: PublicForm = {
  slug: "contact",
  name: "Contact",
  submitLabel: "Send",
  successMessage: "Got it!",
  fields: [
    { name: "fullName", label: "Full name", type: "text", required: true },
    { name: "email", label: "Email", type: "email", required: true },
    { name: "agree", label: "Agree", type: "checkbox", required: true },
    { name: "source", label: "Source", type: "hidden", defaultValue: "nuxt" },
  ],
};

function mountVue(component: any) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const app = createApp(component);
  app.mount(el);
  return {
    el,
    unmount: () => {
      app.unmount();
      el.remove();
    },
  };
}

const flush = async () => {
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 10));
  await nextTick();
};

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("Vue FormBlock", () => {
  it("validates, submits, emits success, and renders thank-you message", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, message: "Got it!" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const onSuccess = vi.fn();

    const { el, unmount } = mountVue({
      render: () => h(FormBlock, { form: contactForm, onSuccess }),
    });

    const form = el.querySelector("form")!;
    form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    await flush();
    expect(el.textContent).toContain("Full name is required.");
    expect(fetchSpy).not.toHaveBeenCalled();

    const nameInput = el.querySelector('input[name="fullName"]') as HTMLInputElement;
    nameInput.value = "Grace Hopper";
    nameInput.dispatchEvent(new Event("input"));

    const emailInput = el.querySelector('input[name="email"]') as HTMLInputElement;
    emailInput.value = "grace@example.com";
    emailInput.dispatchEvent(new Event("input"));

    const agreeInput = el.querySelector('input[name="agree"]') as HTMLInputElement;
    agreeInput.checked = true;
    agreeInput.dispatchEvent(new Event("change"));

    await flush();
    form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    await flush();

    expect(el.textContent).toContain("Got it!");
    expect(onSuccess).toHaveBeenCalledTimes(1);
    const sent = JSON.parse(String(fetchSpy.mock.calls[0]![1]!.body));
    expect(sent.values).toEqual({
      fullName: "Grace Hopper",
      email: "grace@example.com",
      agree: true,
      source: "nuxt",
    });

    unmount();
  });

  it("supports a custom #captcha slot", async () => {
    const captchaForm: PublicForm = {
      slug: "secure",
      name: "Secure",
      submitLabel: "Send",
      successMessage: "Verified!",
      captcha: { provider: "custom", siteKey: "pk" },
      fields: [{ name: "email", label: "Email", type: "email", required: true }],
    };
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, message: "Verified!" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const { el, unmount } = mountVue({
      render: () =>
        h(
          FormBlock,
          { form: captchaForm },
          {
            captcha: ({ onToken }: { onToken: (token: string) => void }) =>
              h("button", { type: "button", class: "solve", onClick: () => onToken("vue-token") }, "Solve"),
          },
        ),
    });

    const emailInput = el.querySelector('input[name="email"]') as HTMLInputElement;
    emailInput.value = "test@example.com";
    emailInput.dispatchEvent(new Event("input"));
    (el.querySelector(".solve") as HTMLButtonElement).click();
    await flush();

    el.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    await flush();

    expect(el.textContent).toContain("Verified!");
    expect(JSON.parse(String(fetchSpy.mock.calls[0]![1]!.body)).captchaToken).toBe("vue-token");
    unmount();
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
    const { el, unmount } = mountVue({
      render: () =>
        h(
          FormBlock,
          { form: rawDoc },
          { captcha: ({ captcha }: { captcha: { provider: string } }) => h("span", null, `Widget: ${captcha.provider}`) },
        ),
    });
    await flush();
    expect(el.textContent).toContain("Widget: custom");
    unmount();
  });
});
