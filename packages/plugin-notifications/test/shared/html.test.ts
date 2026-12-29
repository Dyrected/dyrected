import { describe, expect, it, vi } from "vitest";
import { escapeHtml, htmlToText, sanitizeEmailHtml, textToHtml } from "../../src/shared/html.js";
import { renderTemplate } from "../../src/shared/template.js";
import { runRule, ruleProblems, type NotificationRule } from "../../src/shared/rules.js";
import { sendEmail } from "../../src/server/channels/index.js";

describe("cleaning HTML for email", () => {
  it("keeps basic formatting", () => {
    const html = "<p>Hi <strong>Ada</strong>, <em>welcome</em> and <u>read</u> <s>this</s>.</p><ul><li>One</li></ul><h2>Title</h2>";
    expect(sanitizeEmailHtml(html)).toBe(html);
  });

  it("removes scripts with what is inside them, event handlers and styles", () => {
    const dirty = '<p onclick="steal()" style="x">Hi</p><script>alert(1)</script><style>p{}</style><img src=x onerror=alert(1)><iframe src="//evil"></iframe>';
    expect(sanitizeEmailHtml(dirty)).toBe("<p>Hi</p>");
  });

  it("keeps web and mail links, drops javascript links, and adds rel", () => {
    expect(sanitizeEmailHtml('<a href="https://example.com/a?b=1&amp;c=2" target="_blank" onclick="x">Go</a>')).toBe('<a href="https://example.com/a?b=1&amp;c=2" rel="noopener noreferrer">Go</a>');
    expect(sanitizeEmailHtml('<a href="mailto:a@b.co">Mail</a>')).toContain('href="mailto:a@b.co"');
    expect(sanitizeEmailHtml('<a href="javascript:alert(1)">x</a>')).toBe("<a>x</a>");
    expect(sanitizeEmailHtml('<a href="  JaVaScRiPt:alert(1)">x</a>')).toBe("<a>x</a>");
    expect(sanitizeEmailHtml('<a href="data:text/html,<b>">x</a>')).toBe("<a>x</a>");
  });

  it("lowercases tags and closes only allowed ones", () => {
    expect(sanitizeEmailHtml("<P>Hi</P><BLINK>x</BLINK>")).toBe("<p>Hi</p>x");
  });
});

describe("HTML as plain text", () => {
  it("keeps paragraphs, line breaks, lists and links readable", () => {
    const text = htmlToText('<p>Hello <strong>Ada</strong></p><p>Line one<br>Line two</p><ul><li>One</li><li>Two</li></ul><p><a href="https://example.com">Open</a></p>');
    expect(text).toBe("Hello Ada\n\nLine one\nLine two\n\n- One\n- Two\n\nOpen (https://example.com)");
  });

  it("decodes entities and never leaves tags", () => {
    expect(htmlToText("<p>Tom &amp; Jerry &lt;3 &#8217;</p>")).toBe("Tom & Jerry <3 ’");
    expect(htmlToText("<script>x()</script><p>ok</p>")).toBe("ok");
  });

  it("turns written text into paragraphs, escaped", () => {
    expect(textToHtml("Hi <b>\nthere\n\nNext")).toBe("<p>Hi &lt;b&gt;<br>there</p><p>Next</p>");
  });
});

describe("filling an HTML template", () => {
  it("escapes values, so a form field cannot add tags", () => {
    const doc = { name: '<img src=x onerror="alert(1)">Ada & co' };
    expect(renderTemplate("<p>Hi {{ doc.name }}</p>", { doc }, { escape: true })).toBe("<p>Hi &lt;img src=x onerror=&quot;alert(1)&quot;&gt;Ada &amp; co</p>");
    expect(renderTemplate("Hi {{ doc.name }}", { doc })).toBe(`Hi ${doc.name}`);
    expect(escapeHtml("a'b")).toBe("a&#39;b");
  });
});

describe("a rule that writes HTML", () => {
  const rule: NotificationRule = { name: "Welcome", collection: "people", on: "create", channel: "email", to: "{{ doc.email }}", subject: "Hi", body: "<p>Hello <strong>{{ doc.name }}</strong></p>", format: "html" };
  const context = { collection: "people", event: "create" as const, doc: { name: "<b>Ada</b>", email: "ada@example.com" } };

  it("builds an HTML message with the values escaped", () => {
    expect(runRule(rule, context)).toMatchObject({ status: "message", format: "html", body: "<p>Hello <strong>&lt;b&gt;Ada&lt;/b&gt;</strong></p>" });
  });

  it("leaves a text rule as text", () => {
    const outcome = runRule({ ...rule, format: undefined, body: "Hello {{ doc.name }}" }, context);
    expect(outcome).toMatchObject({ status: "message", body: "Hello <b>Ada</b>" });
    expect(outcome).not.toHaveProperty("format");
  });

  it("counts an empty paragraph as an empty message", () => {
    expect(runRule({ ...rule, body: "<p></p>" }, context)).toMatchObject({ status: "error", error: "The message came out empty." });
  });

  it("is refused for any channel but email", () => {
    const problems = ruleProblems({ ...rule, channel: "slack", to: "x" }, { collections: ["people"], channels: ["slack", "email"] });
    expect(problems.join(" ")).toMatch(/Only email can send HTML/);
    expect(ruleProblems(rule, { collections: ["people"], channels: ["email"] })).toEqual([]);
  });
});

describe("sending an HTML message", () => {
  it("sends the cleaned HTML and a plain-text copy through Resend", async () => {
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await sendEmail({ id: "1", channel: "email", to: "ada@example.com", subject: "Hi", body: "<p>Hello <strong>Ada</strong></p><script>x()</script>", format: "html" }, { from: "a@b.co" }, "key");
    const sent = JSON.parse(((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]).body as string);
    expect(sent).toMatchObject({ html: "<p>Hello <strong>Ada</strong></p>", text: "Hello Ada" });
    vi.unstubAllGlobals();
  });

  it("sends only text when the message is text", async () => {
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await sendEmail({ id: "1", channel: "email", to: "ada@example.com", body: "<b>not html</b>" }, { from: "a@b.co" }, "key");
    const sent = JSON.parse(((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]).body as string);
    expect(sent.text).toBe("<b>not html</b>");
    expect(sent).not.toHaveProperty("html");
    vi.unstubAllGlobals();
  });

  it("splits comma-separated recipients into an array for direct sends", async () => {
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await sendEmail({ id: "2", channel: "email", to: "ada@example.com, team@example.com, ADA@example.com", body: "Hi" }, { from: "a@b.co" }, "key");
    const sent = JSON.parse(((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]).body as string);
    expect(sent.to).toEqual(["ada@example.com", "team@example.com"]);
    vi.unstubAllGlobals();
  });
});

describe("broken or hostile markup", () => {
  it("shows a tag that never closes as text, so it cannot swallow what follows", () => {
    expect(sanitizeEmailHtml("<p>Hi</p><img src=x onerror=alert(1) <p>Next</p>")).toBe("<p>Hi</p>&lt;img src=x onerror=alert(1) <p>Next</p>");
  });

  it("keeps a plain less-than sign as text", () => {
    expect(sanitizeEmailHtml("<p>1 < 2 and 3 > 2</p>")).toBe("<p>1 &lt; 2 and 3 &gt; 2</p>");
  });

  it("preserves branded table layouts, safe inline styles, and https images while stripping dangerous CSS", () => {
    const branded = `<!doctype html><html><head><title>Hi</title><style>body{}</style></head><body><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#fff;max-width:600px;background-image:url(javascript:alert(1));behavior:url(x)"><tr><td style="padding:16px;color:#111" onclick="evil()"><img src="https://example.com/logo.png" alt="Acme" width="120" style="display:block"><img src="data:image/svg+xml,<svg>" alt="bad"></td></tr></table></body></html>`;
    const clean = sanitizeEmailHtml(branded);
    expect(clean).toContain('<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="background-color:#fff;max-width:600px">');
    expect(clean).toContain('<td style="padding:16px;color:#111">');
    expect(clean).toContain('<img src="https://example.com/logo.png" alt="Acme" width="120" style="display:block">');
    expect(clean).not.toContain("javascript:");
    expect(clean).not.toContain("behavior");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("data:image");
    expect(clean).not.toContain("<head");
    expect(clean).not.toContain("<!doctype");
  });

  it("converts table emails into readable plain text", () => {
    expect(htmlToText("<table><tr><td>Name</td><td>Ada</td></tr><tr><td>Plan</td><td>Pro</td></tr></table>")).toBe("Name Ada\nPlan Pro");
  });
});

describe("dynamic object filters", () => {
  const ctx = { doc: { data: { fullName: "Ada Lovelace", email: "ada@example.com", note: "<b>hi</b>", empty: "" } } };

  it("renders entries as plain text lines or escaped HTML rows", () => {
    expect(renderTemplate("{{ doc.data | entries }}", ctx)).toBe("Full name: Ada Lovelace\nEmail: ada@example.com\nNote: <b>hi</b>");
    const html = renderTemplate("{{ doc.data | entries }}", ctx, { escape: true });
    expect(html).toContain("<strong>Full name:</strong> Ada Lovelace");
    expect(html).toContain("&lt;b&gt;hi&lt;/b&gt;");
    expect(html).not.toContain("<b>hi</b>");
    expect(html).not.toContain("Empty");
  });

  it("renders table filter as email-safe escaped table rows", () => {
    const html = renderTemplate("{{ doc.data | table }}", ctx, { escape: true });
    expect(html).toContain('<table role="presentation"');
    expect(html).toContain("Ada Lovelace");
    expect(html).toContain("&lt;b&gt;hi&lt;/b&gt;");
    expect(html).not.toContain("<b>hi</b>");
  });
});
