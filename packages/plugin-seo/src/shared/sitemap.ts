import type { RobotsGroup, RobotsOptions, SitemapEntry } from "./types.js";

const escapeXml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** The text of `/sitemap.xml` for the pages you give it. Pages with `alternates` get an `hreflang` link for each language. */
export function buildSitemapXml(entries: SitemapEntry[]): string {
  const multilingual = entries.some((entry) => entry.alternates && Object.keys(entry.alternates.languages).length > 0);
  const urls = entries
    .map((entry) => {
      const links = Object.entries(entry.alternates?.languages ?? {})
        .map(([language, href]) => `\n    <xhtml:link rel="alternate" hreflang="${escapeXml(language)}" href="${escapeXml(href)}"/>`)
        .join("");
      return `  <url>\n    <loc>${escapeXml(entry.url)}</loc>${entry.lastModified ? `\n    <lastmod>${escapeXml(entry.lastModified)}</lastmod>` : ""}${links}\n  </url>`;
    })
    .join("\n");
  const namespaces = `xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${multilingual ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ""}`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset ${namespaces}>\n${urls}\n</urlset>\n`;
}

/**
 * Crawlers that collect content to train or power AI products. `blockAiCrawlers: true` blocks these. The list
 * changes over time, so copy it into `groups` if you need to control it yourself.
 */
export const AI_CRAWLERS = ["GPTBot", "ChatGPT-User", "ClaudeBot", "anthropic-ai", "Google-Extended", "CCBot", "PerplexityBot"] as const;

const rulesFor = (group: RobotsGroup) =>
  [`User-agent: ${(Array.isArray(group.userAgent) ? group.userAgent : [group.userAgent]).join("\nUser-agent: ")}`,
    ...(group.allow ?? []).map((path) => `Allow: ${path}`),
    ...(group.disallow ?? []).map((path) => `Disallow: ${path}`)].join("\n");

/**
 * The text of `/robots.txt`. It always points crawlers at the sitemap, unless the whole site is blocked.
 *
 * @param indexable Pass `false` to block everything, which is what a staging site wants. `createSeo` does this for you.
 */
export function buildRobotsTxt(options: RobotsOptions | undefined, sitemapUrl: string, indexable = true): string {
  const everyone: RobotsGroup = { userAgent: "*", allow: options?.allow, disallow: options?.blockAll || !indexable ? ["/"] : options?.disallow };
  if (!everyone.allow?.length && !everyone.disallow?.length) everyone.allow = ["/"];
  const groups: RobotsGroup[] = [everyone];
  if (options?.blockAiCrawlers) groups.push({ userAgent: [...AI_CRAWLERS], disallow: ["/"] });
  groups.push(...(options?.groups ?? []));
  const blocked = everyone.disallow?.includes("/") && !everyone.allow?.length;
  return `${groups.map(rulesFor).join("\n\n")}\n${blocked ? "" : `\nSitemap: ${sitemapUrl}\n`}`;
}
