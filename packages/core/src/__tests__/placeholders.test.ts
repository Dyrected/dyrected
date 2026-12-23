import { describe, expect, it } from "vitest";
import { collectPlaceholderGlobals, interpolateTemplate } from "../utils/placeholders.js";

const globals = {
  pricing: { pro: 99, label: "Pro & Team", empty: "", email: "Legal@Example.com", on: false, tiers: { a: "1" } },
};
const fill = (template: string, options?: { escapeHtml?: boolean }) =>
  interpolateTemplate(template, { globals }, options);

describe("interpolateTemplate", () => {
  it("reads a global with or without the globals prefix", () => {
    expect(fill("{{ globals.pricing.pro }} {{pricing.pro}} {{ pricing.tiers.a }} {{ pricing.on }}")).toBe(
      "99 99 1 false",
    );
  });

  it("applies filters in order", () => {
    expect(fill("{{ pricing.pro | currency('USD') }}")).toBe("$99.00");
    expect(fill("{{ pricing.email | lowercase }}")).toBe("legal@example.com");
    expect(fill("{{ pricing.missing | default('$29') }}")).toBe("$29");
    expect(fill('{{ pricing.empty | default("a | b") }}')).toBe("a | b");
    expect(fill("{{ pricing.missing | default('5') | currency('EUR') }}")).toBe("€5.00");
  });

  it("leaves a value alone when a filter cannot apply", () => {
    expect(fill("{{ pricing.label | currency('USD') }}")).toBe("Pro & Team");
    expect(fill("{{ pricing.pro | currency('nope') }}")).toBe("99");
    expect(fill("{{ pricing.pro | unknown }}")).toBe("99");
  });

  it("renders missing values and non-text values as empty", () => {
    expect(fill("[{{ pricing.missing }}][{{ pricing.tiers }}][{{ globals.nope.field }}]")).toBe("[][][]");
  });

  it("does not read inherited properties", () => {
    expect(fill("[{{ pricing.constructor.name }}][{{ pricing.__proto__.x }}]")).toBe("[][]");
    expect(fill("{{ constructor.name }}")).toBe("{{ constructor.name }}");
  });

  it("leaves text that is not a placeholder", () => {
    for (const text of ["{{ item.title }}", "{{ pricing }}", "{{ a + b }}", "{{ pricing.pro | ??? }}", "{{ }}"]) {
      expect(fill(text)).toBe(text);
    }
  });

  it("writes escaped braces literally", () => {
    expect(fill("Use \\{{ pricing.pro }} here")).toBe("Use {{ pricing.pro }} here");
  });

  it("follows nested placeholders to a limited depth", () => {
    const context = { globals: { a: { one: "{{ a.two }}!", two: "done", loop: "x{{ a.loop }}" } } };
    expect(interpolateTemplate("{{ a.one }}", context)).toBe("done!");
    expect(interpolateTemplate("{{ a.loop }}", context)).toBe("x");
  });

  it("stops after three levels of nesting", () => {
    const chain = { one: "1{{ a.two }}", two: "2{{ a.three }}", three: "3{{ a.four }}", four: "4{{ a.five }}", five: "5" };
    expect(interpolateTemplate("{{ a.one }}", { globals: { a: chain } })).toBe("123");
  });

  it("escapes values and reads entity-encoded filters in HTML", () => {
    expect(fill("<p>{{&nbsp;pricing.label }} {{ pricing.x | default(&#39;<b>&#39;) }}</p>", { escapeHtml: true })).toBe(
      "<p>Pro &amp; Team &lt;b&gt;</p>",
    );
  });

  it("blocks unsafe link schemes in HTML", () => {
    const context = { globals: { site: { bad: "javascript:alert(1)", good: "https://example.com" } } };
    const html = '<a href="{{ site.bad }}">a</a><a href="{{ site.good }}">b</a>';
    expect(interpolateTemplate(html, context, { escapeHtml: true })).toBe(
      '<a href="#">a</a><a href="https://example.com">b</a>',
    );
  });

  it("leaves link-like text outside tags as written", () => {
    const html = '<p>{{ pricing.pro }}</p><pre> href="javascript:void(0)" src="data:x"</pre>';
    expect(fill(html, { escapeHtml: true })).toBe('<p>99</p><pre> href="javascript:void(0)" src="data:x"</pre>');
  });

  it("accepts curly quotes and an apostrophe inside straight ones", () => {
    expect(fill("{{ pricing.x | default(‘soon’) }} {{ pricing.x | default(“later”) }}")).toBe("soon later");
    expect(fill(`{{ pricing.x | default("don’t") }} {{ pricing.x | default("it's") }}`)).toBe("don’t it's");
  });

  it("walks objects and arrays without changing the input", () => {
    const at = new Date(0);
    const input = { rows: [{ limit: "{{ pricing.pro }} GB", n: 1, at }] };
    expect(interpolateTemplate(input, { globals })).toEqual({ rows: [{ limit: "99 GB", n: 1, at }] });
    expect(input.rows[0].limit).toBe("{{ pricing.pro }} GB");
  });

  it("collects the referenced names, skipping escaped ones", () => {
    expect(collectPlaceholderGlobals({ a: "{{ globals.x.y }} \\{{ z.y }}", b: ["{{ w.v | default('1') }}"] })).toEqual(
      new Set(["x", "w"]),
    );
  });
});
