/**
 * Small, dependency-free helpers for email HTML: both basic rich text and full branded
 * table-based HTML layouts with inline styles and safe images. Scripts, event handlers,
 * unsafe URLs, and dangerous CSS values are always stripped, and interpolated placeholders
 * are HTML-escaped so untrusted form values can never inject markup.
 */

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Makes a value safe to put inside HTML, so a form field can never add tags to the email. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char]!);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const point = code[1]!.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** Tags an email may keep (rich text + email layout tables, images, and inline styling). */
const ALLOWED = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "a",
  "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "div", "span", "hr",
  "pre", "code", "small", "sub", "sup",
  "table", "thead", "tbody", "tfoot", "tr", "td", "th", "img", "center",
]);

/** Wrapper tags unwrapped when a full HTML email document is pasted or loaded from a template. */
const UNWRAP_TAGS = new Set(["html", "body"]);

/** Tags removed together with everything inside them. */
const DROP_WITH_CONTENT = /<(script|style|head|iframe|object|embed|template|noscript|svg|math|form)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const SAFE_LINK = /^(https?:|mailto:)/i;
const SAFE_IMAGE = /^https?:/i;
const UNSAFE_CSS = /(?:expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:|behavior\s*:|-moz-binding|@import|url\s*\(|[<>\{\}])/i;
const SAFE_CSS_PROP = /^[a-z-]+$/;

const VOID_TAGS = new Set(["br", "hr", "img"]);
const TABLE_ATTRS = new Set(["role", "cellpadding", "cellspacing", "border", "width", "height", "align", "valign", "bgcolor"]);
const CELL_ATTRS = new Set(["align", "valign", "width", "height", "bgcolor", "colspan", "rowspan"]);
const IMG_ATTRS = new Set(["alt", "width", "height", "border", "align"]);
const GLOBAL_ATTRS = new Set(["align", "dir"]);

/** A link target that is a web or mail address, or nothing. A `javascript:` or `data:` link is dropped. */
function safeHref(raw: string): string | undefined {
  const href = decodeEntities(raw).trim();
  return SAFE_LINK.test(href) ? href : undefined;
}

/** An image source that uses `http://` or `https://`. Relative, `data:`, and `javascript:` sources are dropped. */
function safeImageSrc(raw: string): string | undefined {
  const src = decodeEntities(raw).trim();
  return SAFE_IMAGE.test(src) ? src : undefined;
}

/** Keeps safe inline CSS declarations (`property: value`) and drops malformed or dangerous ones. */
export function sanitizeInlineStyle(raw: string): string | undefined {
  const decoded = decodeEntities(raw);
  const kept: string[] = [];
  for (const part of decoded.split(";")) {
    const colon = part.indexOf(":");
    if (colon === -1) continue;
    const prop = part.slice(0, colon).trim().toLowerCase();
    const val = part.slice(colon + 1).trim();
    if (!prop || !val) continue;
    if (!SAFE_CSS_PROP.test(prop) || UNSAFE_CSS.test(val)) continue;
    kept.push(`${prop}:${val}`);
  }
  return kept.length > 0 ? kept.join(";") : undefined;
}

/** Extracts HTML attributes as lowercase key/value pairs. */
function parseAttributes(raw: string): Array<[string, string]> {
  const attrs: Array<[string, string]> = [];
  const ATTR = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const match of raw.matchAll(ATTR)) {
    const name = match[1]?.toLowerCase() ?? "";
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    if (name && !name.startsWith("on")) attrs.push([name, value]);
  }
  return attrs;
}

/** A whole tag, with quoted attribute values that may contain `>`. */
const TAG = /<\/?([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^\s"'<>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?)*)\s*\/?>/g;

/** Text between tags. A `<` or `>` that is not part of a tag is shown as text, so a broken tag can never swallow what follows it. */
function escapeStray(text: string): string {
  return text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function safeSimpleAttrValue(name: string, raw: string): string | undefined {
  const val = decodeEntities(raw).trim();
  if (!val) return undefined;
  if (name === "colspan" || name === "rowspan" || name === "cellpadding" || name === "cellspacing" || name === "border") {
    return /^\d+$/.test(val) ? val : undefined;
  }
  if (name === "width" || name === "height") {
    return /^\d+(?:%|px)?$/i.test(val) ? val : undefined;
  }
  if (name === "bgcolor") {
    return /^(?:#[0-9a-f]{3,8}|[a-z]{3,20})$/i.test(val) ? val : undefined;
  }
  if (name === "align") {
    return /^(?:left|right|center|justify)$/i.test(val) ? val.toLowerCase() : undefined;
  }
  if (name === "valign") {
    return /^(?:top|middle|bottom|baseline)$/i.test(val) ? val.toLowerCase() : undefined;
  }
  if (name === "dir") {
    return /^(?:ltr|rtl|auto)$/i.test(val) ? val.toLowerCase() : undefined;
  }
  if (name === "role") {
    return val.toLowerCase() === "presentation" ? "presentation" : undefined;
  }
  return val;
}

/**
 * Cleans HTML for email delivery while keeping email-safe layout markup (tables, inline styles,
 * and `http`/`https` images). Scripts, styles, event handlers, unsafe links, and dangerous CSS are removed.
 */
export function sanitizeEmailHtml(html: string): string {
  const stripped = html
    .replace(/<!doctype\b[^>]*>/gi, "")
    .replace(DROP_WITH_CONTENT, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  let result = "";
  let last = 0;
  for (const match of stripped.matchAll(TAG)) {
    result += escapeStray(stripped.slice(last, match.index));
    last = match.index + match[0].length;
    const [tag, name = "", attributes = ""] = match;
    const lower = name.toLowerCase();
    if (UNWRAP_TAGS.has(lower) || !ALLOWED.has(lower)) continue;
    if (tag.startsWith("</")) {
      if (!VOID_TAGS.has(lower)) result += `</${lower}>`;
      continue;
    }

    const parsed = parseAttributes(attributes);
    const outAttrs: string[] = [];

    if (lower === "a") {
      let href: string | undefined;
      let style: string | undefined;
      for (const [key, val] of parsed) {
        if (key === "href") href = safeHref(val);
        else if (key === "style") style = sanitizeInlineStyle(val);
      }
      if (href) {
        outAttrs.push(`href="${escapeHtml(href)}"`, `rel="noopener noreferrer"`);
      }
      if (style) outAttrs.push(`style="${escapeHtml(style)}"`);
    } else if (lower === "img") {
      let src: string | undefined;
      for (const [key, val] of parsed) {
        if (key === "src") src = safeImageSrc(val);
        else if (key === "style") {
          const safeStyle = sanitizeInlineStyle(val);
          if (safeStyle) outAttrs.push(`style="${escapeHtml(safeStyle)}"`);
        } else if (IMG_ATTRS.has(key)) {
          const safeVal = key === "alt" ? decodeEntities(val) : safeSimpleAttrValue(key, val);
          if (safeVal !== undefined) outAttrs.push(`${key}="${escapeHtml(safeVal)}"`);
        }
      }
      // Drop images without a valid http(s) source (blocks relative probes, data:, and javascript:).
      if (!src) continue;
      outAttrs.unshift(`src="${escapeHtml(src)}"`);
    } else {
      const allowedSet = lower === "table" ? TABLE_ATTRS : lower === "thead" || lower === "tbody" || lower === "tfoot" || lower === "tr" || lower === "td" || lower === "th" ? CELL_ATTRS : GLOBAL_ATTRS;
      for (const [key, val] of parsed) {
        if (key === "style") {
          const safeStyle = sanitizeInlineStyle(val);
          if (safeStyle) outAttrs.push(`style="${escapeHtml(safeStyle)}"`);
        } else if (allowedSet.has(key) || GLOBAL_ATTRS.has(key)) {
          const safeVal = safeSimpleAttrValue(key, val);
          if (safeVal !== undefined) outAttrs.push(`${key}="${escapeHtml(safeVal)}"`);
        }
      }
    }

    result += outAttrs.length > 0 ? `<${lower} ${outAttrs.join(" ")}>` : `<${lower}>`;
  }
  return result + escapeStray(stripped.slice(last));
}

/** The words of an email written in HTML, as plain text, for the part of the message that has no formatting. */
export function htmlToText(html: string): string {
  const text = html
    .replace(/<!doctype\b[^>]*>/gi, "")
    .replace(DROP_WITH_CONTENT, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|blockquote|ul|ol|table)>/gi, "\n\n")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/(td|th)>/gi, " ")
    .replace(/<li\b[^>]*>/gi, "- ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi, (_match, a: string, b: string, label: string) => {
      const href = safeHref(a ?? b ?? "");
      const words = label.replace(/<[^>]*>/g, "").trim();
      return href && words && words !== href ? `${words} (${href})` : words || href || "";
    })
    .replace(/<[^>]*>/g, "");
  return decodeEntities(text).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Plain text as HTML paragraphs, so a message written without formatting opens in the editor as it was. */
export function textToHtml(text: string): string {
  const paragraphs = text.trim().split(/\n{2,}/).filter((paragraph) => paragraph.trim() !== "");
  return paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`).join("");
}

/** Starter branded email layout using inline styles and presentation tables. */
export const DEFAULT_EMAIL_HTML_STARTER = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f6f7f2;padding:24px 12px">
  <tr>
    <td align="center">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;background-color:#ffffff;border:1px solid #dde0d7;border-radius:12px">
        <tr>
          <td style="height:5px;background-color:#b6ff2e;font-size:0;line-height:0">&nbsp;</td>
        </tr>
        <tr>
          <td style="padding:28px 32px 16px">
            <h1 style="margin:0 0 12px;font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:1.3;font-weight:700;color:#171717">Your heading</h1>
            <p style="margin:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#4a4e45">Write your message here. Placeholders like {{ doc.name }} are safely escaped before sending.</p>
          </td>
        </tr>
        <tr>
          <td style="padding:0 32px 24px">
            <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#7a7f74">Sent from your Dyrected site.</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;
