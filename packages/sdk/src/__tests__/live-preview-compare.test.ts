// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPreviewCompare } from "../live-preview-compare.js";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("createPreviewCompare", () => {
  it("outlines a changed value, or what contains it, and puts styles back", async () => {
    document.body.innerHTML = `<h1 data-dy-path="title">A</h1><section data-dy-path="sections.0" style="outline: 1px solid red">B</section>`;
    const [title, section] = Array.from(document.body.children) as HTMLElement[];
    const compare = createPreviewCompare(() => {});

    compare.handle({ type: "dyrected-compare-highlight", paths: ["title", "sections.0.heading", "seo"] });
    expect(title.style.outline).toContain("3px");
    expect(section.style.outline).toContain("3px");

    compare.dispose();
    expect(title.style.outline).toBe("");
    expect(section.style.outline).toBe("1px solid red");
  });

  it("answers when the Admin starts, and reports only the person's own scrolling", () => {
    const reply = vi.fn();
    Object.defineProperty(document.documentElement, "scrollHeight", { value: 2000, configurable: true });
    window.scrollTo = ((to: number | ScrollToOptions, y?: number) =>
      Object.defineProperty(window, "scrollY", { value: typeof to === "object" ? to.top : y, configurable: true })) as any;
    const compare = createPreviewCompare(reply);

    compare.handle({ type: "dyrected-compare-start" });
    expect(reply).toHaveBeenLastCalledWith({ type: "dyrected-compare-ready" });

    compare.handle({ type: "dyrected-compare-scroll-to", ratio: 0.5 });
    window.dispatchEvent(new Event("scroll"));
    expect(reply).toHaveBeenCalledTimes(1);

    window.scrollTo(0, 100);
    window.dispatchEvent(new Event("scroll"));
    expect(reply).toHaveBeenLastCalledWith({ type: "dyrected-compare-scroll", ratio: 100 / (2000 - window.innerHeight) });
    compare.dispose();
  });
});
