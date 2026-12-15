import { FilterXSS, type IWhiteList } from "xss";
import type { RichTextFeature } from "../types/index.js";

/**
 * Save-time cleaning for `richText` fields.
 *
 * A `richText` value is an HTML string that sites render with
 * `dangerouslySetInnerHTML` or `v-html`. Anything an editor (or a request sent
 * straight to the API) puts in it ends up in a visitor's browser, so a
 * `<script>`, an `onerror=` handler or a `javascript:` link is stripped when the
 * document is saved, using an allow-list built from the field's `features`.
 */

/** Tags the editor can always produce, whatever features are switched on. */
const BASE_TAGS = ["p", "br", "hr", "code", "pre", "span"];

/** Extra tags each editor feature adds. */
const FEATURE_TAGS: Record<RichTextFeature, string[]> = {
  bold: ["strong", "b"],
  italic: ["em", "i"],
  underline: ["u"],
  strike: ["s", "del", "strike"],
  heading: ["h1", "h2", "h3", "h4", "h5", "h6"],
  bulletList: ["ul", "li"],
  orderedList: ["ol", "li"],
  blockquote: ["blockquote"],
  align: [],
  link: ["a"],
  table: ["table", "thead", "tbody", "tfoot", "tr", "th", "td", "colgroup", "col", "caption"],
  image: ["img"],
};

const ALL_FEATURES = Object.keys(FEATURE_TAGS) as RichTextFeature[];

/** Block tags that carry `style="text-align: ..."` when the `align` feature is on. */
const ALIGNABLE = ["p", "h1", "h2", "h3", "h4", "h5", "h6"];

/** Attributes allowed per tag. `class` is harmless, and the editor adds some. */
const TAG_ATTRIBUTES: Record<string, string[]> = {
  a: ["href", "title", "target", "rel", "class"],
  img: ["src", "alt", "title", "width", "height", "class"],
  td: ["colspan", "rowspan", "colwidth", "style", "class"],
  th: ["colspan", "rowspan", "colwidth", "style", "class"],
  col: ["span", "style", "class"],
  table: ["style", "class"],
};

const DEFAULT_ATTRIBUTES = ["class"];

/** URL schemes a link or image may use. A URL with no scheme is relative and always fine. */
const SAFE_SCHEMES = new Set(["http", "https", "mailto", "tel"]);

/** The only inline styles the editor writes: alignment and table sizing. */
const ALLOWED_CSS = new Set(["text-align", "width", "min-width"]);
const SAFE_CSS_VALUE = /^(?:left|right|center|justify|\d+(?:\.\d+)?(?:px|%|em|rem))$/i;

/** `rel` may only carry these tokens. */
const SAFE_REL_TOKENS = new Set(["noopener", "noreferrer", "nofollow", "ugc", "sponsor"]);

/**
 * Decodes the HTML entities a browser decodes in an attribute value before it
 * reads a URL. `href="javascript&colon;alert(1)"` runs as `javascript:alert(1)`,
 * so the check has to look at the decoded text. Only the entities that can
 * spell or break up a scheme matter here: numeric ones, `&colon;`, and the
 * whitespace entities.
 */
function decodeUrlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec: string) => safeCodePoint(parseInt(dec, 10)))
    .replace(/&colon;?/gi, ":")
    .replace(/&(?:tab|newline|nbsp);?/gi, " ")
    .replace(/&amp;?/gi, "&");
}

function safeCodePoint(code: number): string {
  return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
}

/**
 * True for a URL a browser can safely follow or load from rich text.
 * Entities are decoded, then whitespace and control characters are removed,
 * because browsers ignore them inside a scheme (`java\tscript:` runs as
 * `javascript:`). A URL with no scheme is relative and is always allowed.
 */
function isSafeUrl(value: string): boolean {
  // eslint-disable-next-line no-control-regex
  const compact = decodeUrlEntities(value).replace(/[\u0000-\u001f\u007f\s]+/g, "");
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(compact);
  return scheme ? SAFE_SCHEMES.has(scheme[1].toLowerCase()) : true;
}

/** Escapes a value for use inside a double-quoted attribute. */
function escapeAttribute(value: string): string {
  return value.replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function cleanStyle(value: string): string {
  return value
    .split(";")
    .map((declaration) => declaration.trim())
    .filter(Boolean)
    .map((declaration) => {
      const colon = declaration.indexOf(":");
      if (colon === -1) return "";
      const property = declaration.slice(0, colon).trim().toLowerCase();
      const cssValue = declaration.slice(colon + 1).trim();
      return ALLOWED_CSS.has(property) && SAFE_CSS_VALUE.test(cssValue) ? `${property}: ${cssValue}` : "";
    })
    .filter(Boolean)
    .join("; ");
}

function buildWhitelist(features: readonly RichTextFeature[] | undefined): IWhiteList {
  const enabled = features ?? ALL_FEATURES;
  const tags = new Set<string>(BASE_TAGS);
  for (const feature of enabled) {
    for (const tag of FEATURE_TAGS[feature] ?? []) tags.add(tag);
  }
  const alignEnabled = enabled.includes("align");

  const whitelist: IWhiteList = {};
  for (const tag of tags) {
    const attributes = new Set(TAG_ATTRIBUTES[tag] ?? DEFAULT_ATTRIBUTES);
    if (alignEnabled && ALIGNABLE.includes(tag)) attributes.add("style");
    whitelist[tag] = [...attributes];
  }
  return whitelist;
}

const filterCache = new Map<string, FilterXSS>();

function filterFor(features: readonly RichTextFeature[] | undefined): FilterXSS {
  const key = features ? [...features].sort().join(",") : "*";
  let filter = filterCache.get(key);
  if (!filter) {
    filter = new FilterXSS({
      whiteList: buildWhitelist(features),
      // Unknown tags are removed but their text is kept; these are removed with their content.
      stripIgnoreTag: true,
      // Only tags that wrap content. Void tags such as <embed> have no body to
      // strip, and listing them makes the library print "[removed]".
      stripIgnoreTagBody: ["script", "style", "iframe", "object", "noscript", "template"],
      onTagAttr(_tag, name, value, isWhiteAttr) {
        // An attribute outside the allow-list is dropped by the library.
        if (!isWhiteAttr) return undefined;
        // Returning "" drops the attribute; a string replaces it.
        if (name === "href" || name === "src") {
          return isSafeUrl(value) ? `${name}="${escapeAttribute(value)}"` : "";
        }
        if (name === "style") {
          const cleaned = cleanStyle(value);
          return cleaned ? `style="${cleaned}"` : "";
        }
        if (name === "target") return value === "_blank" || value === "_self" ? undefined : "";
        if (name === "rel") {
          const tokens = value
            .toLowerCase()
            .split(/\s+/)
            .filter((token) => SAFE_REL_TOKENS.has(token));
          return tokens.length ? `rel="${tokens.join(" ")}"` : "";
        }
        return undefined;
      },
    });
    filterCache.set(key, filter);
  }
  return filter;
}

/**
 * Cleans a rich-text HTML string.
 *
 * - Tags outside the field's `features` allow-list are removed, keeping their text.
 * - `<script>`, `<style>`, `<iframe>`, `<object>` and `<embed>` are removed with their content.
 * - Event attributes (`onclick`, `onerror`, ...) never survive.
 * - Links and images keep `http(s)`, `mailto`, `tel`, relative and `#anchor` URLs only.
 * - Inline styles are limited to `text-align`, `width` and `min-width` with plain values.
 *
 * Clean HTML from the Admin editor passes through unchanged.
 *
 * @param html The stored value.
 * @param features The field's `features`. Omit it to allow every editor feature,
 * which matches a field with no `features` set.
 */
export function sanitizeRichText(
  html: string,
  features?: readonly RichTextFeature[],
): string {
  if (typeof html !== "string" || html === "") return html;
  return filterFor(features).process(html);
}
