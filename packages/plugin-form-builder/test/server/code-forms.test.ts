import { describe, expect, it } from "vitest";
import { createDyrectedApp } from "@dyrected/core/server";
import { InMemoryAdapter } from "@dyrected/core/conformance";
import { defineConfig } from "@dyrected/core";
import { formBuilderPlugin, FORMS, type CodeForm } from "../../src/server/index.js";

const contact: CodeForm = {
  slug: "contact-us",
  name: "Contact us",
  fields: [{ name: "email", label: "Email", type: "email", required: true }],
};

describe("forms declared in code", () => {
  it("is there the first time a page asks for it by slug", async () => {
    const app = await createDyrectedApp(
      defineConfig({ collections: [], globals: [], db: new InMemoryAdapter(), plugins: [formBuilderPlugin({ forms: [contact] })] }),
    );

    const response = await app.request(`/api/collections/${FORMS}?where[slug][equals]=contact-us`);
    const { docs } = (await response.json()) as { docs: Record<string, unknown>[] };

    expect(docs).toMatchObject([{ id: "contact-us", slug: "contact-us", name: "Contact us", submitLabel: "Send", enabled: true }]);
  });

  it("can be placed on a starter page before anyone has opened the form", async () => {
    const app = await createDyrectedApp(
      defineConfig({
        collections: [],
        globals: [
          {
            slug: "home",
            access: { read: () => true },
            fields: [{ name: "layout", type: "blocks", blocks: [] }],
            initialData: { layout: [{ blockType: "form-builder_form", form: "contact-us" }] },
          },
        ],
        db: new InMemoryAdapter(),
        plugins: [formBuilderPlugin({ forms: [contact] })],
      }),
    );

    const home = (await (await app.request("/api/globals/home?depth=0")).json()) as { layout: unknown[] };
    const forms = await app.request(`/api/collections/${FORMS}?where[slug][equals]=contact-us`);

    expect(home.layout).toMatchObject([{ blockType: "form-builder_form", form: "contact-us" }]);
    expect(((await forms.json()) as { total: number }).total).toBe(1);
  });

  it.each([
    ["a bad slug", [{ ...contact, slug: "Contact Us" }], /slug must use/],
    ["a repeated slug", [contact, contact], /already has the slug/],
    ["a broken field", [{ ...contact, fields: [] }], /at least one field/],
    ["an unsafe redirect", [{ ...contact, redirectUrl: "javascript:alert(1)" }], /redirect address/],
  ])("stops the app from starting with %s", (_label: string, forms: CodeForm[], message: RegExp) => {
    expect(() => formBuilderPlugin({ forms })).toThrow(message);
  });
});
