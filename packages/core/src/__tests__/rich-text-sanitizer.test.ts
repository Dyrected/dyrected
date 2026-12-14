import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDyrectedApp } from "../app.js";
import { hashPassword } from "../auth/password.js";
import { defineCollection, defineConfig, defineGlobal } from "../index.js";
import { sanitizeRichText } from "../utils/rich-text-sanitizer.js";
import { InMemoryAdapter } from "./mocks.js";

describe("sanitizeRichText: what must be removed", () => {
  it.each([
    ["a script tag and its content", '<p>Hi</p><script>alert(1)</script>', "<p>Hi</p>"],
    ["an inline event handler", '<p onclick="steal()">Hi</p>', "<p>Hi</p>"],
    ["an onerror on an image", '<img src="x" onerror="alert(1)">', '<img src="x">'],
    ["a javascript: link", '<a href="javascript:alert(1)">go</a>', "<a>go</a>"],
    ["a javascript: link split by whitespace", '<a href="java\tscript:alert(1)">go</a>', "<a>go</a>"],
    ["a javascript: link in mixed case", '<a href="JaVaScRiPt:alert(1)">go</a>', "<a>go</a>"],
    ["a javascript: link spelled with &colon;", '<a href="javascript&colon;alert(1)">go</a>', "<a>go</a>"],
    ["a javascript: link with a numeric entity", '<a href="&#106;avascript:alert(1)">go</a>', "<a>go</a>"],
    ["a javascript: link with a hex entity", '<a href="&#x6A;avascript:alert(1)">go</a>', "<a>go</a>"],
    ["a javascript: link broken up by an entity tab", '<a href="jav&Tab;ascript:alert(1)">go</a>', "<a>go</a>"],
    ["a javascript: link in an unquoted attribute", "<a href=javascript:alert(1)>go</a>", "<a>go</a>"],
    ["a javascript: image source", '<img src="javascript:alert(1)">', "<img>"],
    ["a data: link", '<a href="data:text/html;base64,PHNjcmlwdD4=">go</a>', "<a>go</a>"],
    ["a vbscript: link", '<a href="vbscript:msgbox(1)">go</a>', "<a>go</a>"],
    ["an iframe and its content", '<p>a</p><iframe src="https://evil.example">x</iframe>', "<p>a</p>"],
    ["an object and an embed", '<object data="x"></object><embed src="x">', ""],
    ["a style block", "<style>body{display:none}</style><p>ok</p>", "<p>ok</p>"],
    ["a form", '<form action="https://evil.example"><input name="pw"></form>', ""],
    ["a CSS url() in an inline style", '<p style="background:url(javascript:alert(1))">x</p>', "<p>x</p>"],
    ["an SVG with a handler", '<svg onload="alert(1)"><circle/></svg>', ""],
  ])("removes %s", (_label, input, expected) => {
    expect(sanitizeRichText(input)).toBe(expected);
  });

  it("does not let a closing-tag trick smuggle a script through", () => {
    const out = sanitizeRichText("<scr<script>ipt>alert(1)</scr</script>ipt>");
    expect(out.toLowerCase()).not.toContain("<script");
    expect(out).not.toMatch(/<[^>]*\son\w+=/i);
  });

  it("keeps the text of a tag it removes", () => {
    expect(sanitizeRichText("<marquee>Hello</marquee>")).toBe("Hello");
  });
});

describe("sanitizeRichText: what the editor produces passes through", () => {
  it.each([
    "<p>Plain <strong>bold</strong> and <em>italic</em> and <u>underlined</u> and <s>struck</s>.</p>",
    "<h2>Heading</h2><p>Body</p>",
    "<ul><li><p>one</p></li><li><p>two</p></li></ul>",
    "<ol><li><p>one</p></li></ol>",
    "<blockquote><p>quoted</p></blockquote>",
    '<p><a href="https://example.com/a?b=1#c" rel="noopener noreferrer">link</a></p>',
    '<p><a href="/search?a=1&amp;b=2">query</a> <a href="docs/page.html">bare relative</a></p>',
    '<p><a href="/about">relative</a> <a href="#top">anchor</a> <a href="mailto:a@b.co">mail</a> <a href="tel:+123">call</a></p>',
    '<img src="/media/photo.jpg" alt="A photo" class="rounded-md max-w-full h-auto my-4">',
    '<p style="text-align: center">centered</p>',
    "<pre><code>const a = 1</code></pre><hr><p>after<br>break</p>",
    '<table class="dy-border-collapse"><tbody><tr><th colspan="2">h</th></tr><tr><td colspan="1" rowspan="1">c</td></tr></tbody></table>',
  ])("leaves %s unchanged", (html) => {
    expect(sanitizeRichText(html)).toBe(html);
  });

  it("keeps target=_blank links and the safe rel tokens", () => {
    const html = '<a href="https://example.com" target="_blank" rel="noopener noreferrer">x</a>';
    expect(sanitizeRichText(html)).toBe(html);
  });

  it("drops an unknown rel token and a target other than _blank/_self", () => {
    expect(sanitizeRichText('<a href="/x" target="_top" rel="opener">x</a>')).toBe('<a href="/x">x</a>');
  });

  it("returns an empty string and non-strings untouched", () => {
    expect(sanitizeRichText("")).toBe("");
  });
});

describe("sanitizeRichText: the field's features are the allow-list", () => {
  it("removes tags for a feature that is switched off", () => {
    const html = "<h2>T</h2><p><strong>b</strong> <a href=\"/x\">l</a></p><ul><li>i</li></ul>";
    expect(sanitizeRichText(html, ["bold"])).toBe("T<p><strong>b</strong> l</p>i");
  });

  it("allows images only with the image feature", () => {
    expect(sanitizeRichText('<img src="/a.png">', ["bold"])).toBe("");
    expect(sanitizeRichText('<img src="/a.png">', ["image"])).toBe('<img src="/a.png">');
  });

  it("allows text-align only with the align feature", () => {
    expect(sanitizeRichText('<p style="text-align: right">x</p>', ["bold"])).toBe("<p>x</p>");
    expect(sanitizeRichText('<p style="text-align: right">x</p>', ["align"])).toBe('<p style="text-align: right">x</p>');
  });

  it("keeps only the safe declarations of a style", () => {
    expect(sanitizeRichText('<p style="text-align:center;position:fixed;color:red">x</p>', ["align"])).toBe(
      '<p style="text-align: center">x</p>',
    );
  });
});

describe("rich text is cleaned when a document is saved", () => {
  const originalEnv = { ...process.env };
  beforeEach(() => {
    process.env.DYRECTED_JWT_SECRET = "dyrected-test-secret";
  });
  afterEach(() => {
    process.env = { ...originalEnv };
  });

  const dirty = '<p onclick="x()">Hi</p><script>alert(1)</script>';
  const clean = "<p>Hi</p>";

  async function setup() {
    const db = new InMemoryAdapter();
    db.seed("__users", [
      { id: "u1", email: "e@example.com", password: await hashPassword("pw-correct"), roles: "editor", status: "active" },
    ]);
    const open = { read: true, create: true, update: true };
    const app = await createDyrectedApp(
      defineConfig({
        collections: [
          defineCollection({ slug: "__users", auth: true, access: { read: true }, fields: [] as never } as never),
          defineCollection({
            slug: "posts",
            access: open,
            fields: [
              { name: "body", type: "richText" },
              { name: "lead", type: "richText", features: ["bold"] },
              { name: "raw", type: "richText", sanitize: false },
              { name: "sections", type: "array", fields: [{ name: "text", type: "richText" }] },
              {
                name: "layout",
                type: "blocks",
                blocks: [{ slug: "copy", fields: [{ name: "html", type: "richText" }] }],
              },
              { type: "row", fields: [{ name: "side", type: "richText" }] },
            ] as never,
          } as never),
        ],
        globals: [
          defineGlobal({
            slug: "footer",
            access: { read: true, update: true },
            fields: [{ name: "notice", type: "richText" }] as never,
          } as never),
        ],
        db,
      } as never),
    );
    const login = await app.request("/api/collections/__users/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "e@example.com", password: "pw-correct" }),
    });
    const { token } = (await login.json()) as { token: string };
    const send = (method: string, path: string, body: unknown) =>
      app.request(path, {
        method,
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
    return { send };
  }

  it("cleans a top-level field on create, and returns the cleaned value", async () => {
    const { send } = await setup();
    const res = await send("POST", "/api/collections/posts", { body: dirty });
    expect(res.status).toBe(201);
    expect(((await res.json()) as { body: string }).body).toBe(clean);
  });

  it("cleans on update too", async () => {
    const { send } = await setup();
    const created = (await (await send("POST", "/api/collections/posts", { body: "<p>ok</p>" })).json()) as { id: string };
    const res = await send("PATCH", `/api/collections/posts/${created.id}`, { body: dirty });
    expect(((await res.json()) as { body: string }).body).toBe(clean);
  });

  it("applies the field's own features", async () => {
    const { send } = await setup();
    const res = await send("POST", "/api/collections/posts", { lead: "<h2>T</h2><strong>b</strong>" });
    expect(((await res.json()) as { lead: string }).lead).toBe("T<strong>b</strong>");
  });

  it("cleans inside array rows, blocks, and fields laid out in a row", async () => {
    const { send } = await setup();
    const res = await send("POST", "/api/collections/posts", {
      sections: [{ text: dirty }],
      layout: [{ blockType: "copy", html: dirty }],
      side: dirty,
    });
    const body = (await res.json()) as { sections: { text: string }[]; layout: { html: string }[]; side: string };
    expect(body.sections[0].text).toBe(clean);
    expect(body.layout[0].html).toBe(clean);
    expect(body.side).toBe(clean);
  });

  it("cleans a global", async () => {
    const { send } = await setup();
    const res = await send("PATCH", "/api/globals/footer", { notice: dirty });
    expect(((await res.json()) as { notice: string }).notice).toBe(clean);
  });

  it("stores the value exactly as sent when a field opts out with sanitize: false", async () => {
    const { send } = await setup();
    const res = await send("POST", "/api/collections/posts", { raw: dirty });
    expect(((await res.json()) as { raw: string }).raw).toBe(dirty);
  });
});
