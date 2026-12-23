// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { testPluginAdmin } from "@dyrected/core/testing";
import { seoPlugin } from "../../src/server/index.js";
import { SeoPreview } from "../../src/admin/preview.js";

let saved: unknown = {};
vi.mock("@dyrected/react", async (original) => ({
  ...(await original<typeof import("@dyrected/react")>()),
  useAdminClient: () => ({ global: () => ({ get: async () => saved }) }),
}));

afterEach(() => {
  cleanup();
  saved = {};
});

const settings = { siteUrl: "https://example.com", siteName: "Acme", collection: { path: "/{slug}", titleField: "title", descriptionField: "summary" } };
const field = { name: "preview", type: "json", admin: { seo: settings } } as any;
const props = (data: Record<string, unknown>) => ({ value: undefined, onChange: () => {}, field, path: "seo.preview", collection: "pages", data }) as any;

describe("the SEO admin entry", () => {
  it("registers the component the config refers to", async () => {
    const { registered, unused } = await testPluginAdmin(() => seoPlugin({ siteUrl: "https://example.com", collections: ["pages"] }), {
      config: { collections: [{ slug: "media", fields: [] }, { slug: "pages", fields: [] }] } as any,
      admin: () => import("../../src/admin/index.js"),
    });
    expect(registered.map((r) => r.key)).toEqual(["seo.preview"]);
    expect(unused).toEqual([]);
  });
});

describe("SeoPreview", () => {
  it("shows the page as Google would, following what the editor types", () => {
    const { rerender } = render(<SeoPreview {...props({ title: "About", slug: "about", summary: "Who we are" })} />);
    expect(screen.getByText("About | Acme")).toBeTruthy();
    expect(screen.getByText("Who we are")).toBeTruthy();
    expect(screen.getByText("example.com")).toBeTruthy();
    rerender(<SeoPreview {...props({ title: "About", slug: "about", seo: { metaTitle: "Our story" } })} />);
    expect(screen.getByText("Our story | Acme")).toBeTruthy();
  });

  it("warns when text is too long for search, and switches to the social cards", () => {
    render(<SeoPreview {...props({ title: "T".repeat(80), slug: "x", seo: { image: "/i.png", noindex: true } })} />);
    expect(screen.getAllByText(/will be cut off/).length).toBeGreaterThan(0);
    expect(screen.getByText("Hidden from search engines")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "X" }));
    expect(document.querySelector("img")?.getAttribute("src")).toBe("https://example.com/i.png");
    fireEvent.click(screen.getByRole("tab", { name: "LinkedIn" }));
    expect(document.querySelector("img")).toBeTruthy();
  });

  it("shows a placeholder when there is no social image and renders nothing without settings", () => {
    render(<SeoPreview {...props({ title: "T", slug: "x" })} />);
    fireEvent.click(screen.getByRole("tab", { name: "X" }));
    expect(screen.getByText("No social image")).toBeTruthy();
    const { container } = render(<SeoPreview {...({ ...props({}), field: { name: "preview", type: "json" } } as any)} />);
    expect(container.textContent).toBe("");
  });

  it("follows the saved site settings: template, default description and default image", async () => {
    saved = { titleTemplate: "%s — Acme Blog", defaultDescription: "From the settings", defaultImage: "/default.png" };
    render(<SeoPreview {...props({ title: "About", slug: "about" })} />);
    expect(await screen.findByText("About — Acme Blog")).toBeTruthy();
    expect(screen.getByText("From the settings")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "X" }));
    expect(document.querySelector("img")?.getAttribute("src")).toBe("https://example.com/default.png");
  });

  it("still works when the settings cannot be read", async () => {
    saved = Promise.reject(new Error("no access"));
    render(<SeoPreview {...props({ title: "About", slug: "about" })} />);
    expect(await screen.findByText("About | Acme")).toBeTruthy();
  });
});
