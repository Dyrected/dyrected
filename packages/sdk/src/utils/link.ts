/** What a `url` field holds: the editor's link, or a plain address set in code. */
export type DyrectedLinkValue =
  | string
  | { url?: string | null; label?: string | null; newTab?: boolean; noFollow?: boolean }
  | null
  | undefined;

export interface LinkAttributes {
  href: string;
  /** The editor's label, or the address when there is none. */
  label: string;
  target?: "_blank";
  rel?: string;
}

/** Schemes that run code when clicked. Browsers ignore spaces and control characters inside a scheme. */
const UNSAFE_SCHEME = /^(javascript|vbscript|data):/i;

/** The anchor attributes for a `url` field value, or `null` when it has no address that is safe to link to. */
export function linkAttributes(value: DyrectedLinkValue): LinkAttributes | null {
  const link = typeof value === "string" ? { url: value } : value;
  const href = link?.url?.trim();
  // eslint-disable-next-line no-control-regex
  if (!link || !href || UNSAFE_SCHEME.test(href.replace(/[\u0000-\u0020]/g, ""))) return null;
  const rel = [link.newTab && "noopener noreferrer", link.noFollow && "nofollow"].filter(Boolean).join(" ");
  return {
    href,
    label: link.label?.trim() || href,
    ...(link.newTab ? { target: "_blank" as const } : {}),
    ...(rel ? { rel } : {}),
  };
}
