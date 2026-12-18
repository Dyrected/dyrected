/**
 * Small, dependency-free helpers for email written in basic HTML: bold, italic, underline, links, lists and
 * paragraphs. A rule's message is HTML only for email, and it is cleaned before it is saved as a message, so
 * what reaches an inbox is limited to those tags whoever wrote the rule.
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

/** Tags an email may keep. Everything else is removed, and a tag's contents are kept except for the ones in `DROP_WITH_CONTENT`. */
const ALLOWED = new Set(["p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "a", "h1", "h2", "h3", "blockquote", "div", "span", "hr"]);
const DROP_WITH_CONTENT = /<(script|style|iframe|object|embed|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const SAFE_LINK = /^(https?:|mailto:)/i;

/** A link target that is a web or mail address, or nothing. A `javascript:` link is dropped. */
function safeHref(raw: string): string | undefined {
  const href = decodeEntities(raw).trim();
  return SAFE_LINK.test(href) ? href : undefined;
}

/**
 * Reduces HTML to the tags an email may keep. Attributes are removed, except `href` on a link that points to
 * `http`, `https` or `mailto`, which also gets `rel="noopener noreferrer"`.
 */
export function sanitizeEmailHtml(html: string): string {
  const stripped = html.replace(DROP_WITH_CONTENT, "").replace(/<!--[\s\S]*?-->/g, "");
  let result = "";
  let last = 0;
  for (const match of stripped.matchAll(TAG)) {
    result += escapeStray(stripped.slice(last, match.index));
    last = match.index + match[0].length;
    const [tag, name = "", attributes = ""] = match;
    const lower = name.toLowerCase();
    if (!ALLOWED.has(lower)) continue;
    if (tag.startsWith("</")) {
      result += `</${lower}>`;
    } else if (lower === "a") {
      const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attributes);
      const safe = href ? safeHref(href[1] ?? href[2] ?? href[3] ?? "") : undefined;
      result += safe ? `<a href="${escapeHtml(safe)}" rel="noopener noreferrer">` : "<a>";
    } else {
      result += `<${lower}>`;
    }
  }
  return result + escapeStray(stripped.slice(last));
}

/** A whole tag, with quoted attribute values that may contain `>`. */
const TAG = /<\/?([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^\s"'<>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?)*)\s*\/?>/g;

/** Text between tags. A `<` or `>` that is not part of a tag is shown as text, so a broken tag can never swallow what follows it. */
function escapeStray(text: string): string {
  return text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** The words of an email written in HTML, as plain text, for the part of the message that has no formatting. */
export function htmlToText(html: string): string {
  const text = html
    .replace(DROP_WITH_CONTENT, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|blockquote|ul|ol)>/gi, "\n\n")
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
