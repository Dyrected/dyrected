import type { RobotsOptions, SitemapEntry } from "./types.js";

const escapeXml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** The text of `/sitemap.xml` for the pages you give it. */
export function buildSitemapXml(entries: SitemapEntry[]): string {
  const urls = entries
    .map((entry) => `  <url>\n    <loc>${escapeXml(entry.url)}</loc>${entry.lastModified ? `\n    <lastmod>${escapeXml(entry.lastModified)}</lastmod>` : ""}\n  </url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** The text of `/robots.txt`. It always points crawlers at the sitemap. */
export function buildRobotsTxt(options: RobotsOptions | undefined, sitemapUrl: string): string {
  const rules = options?.blockAll ? ["Disallow: /"] : (options?.disallow?.length ? options.disallow.map((path) => `Disallow: ${path}`) : ["Allow: /"]);
  return `User-agent: *\n${rules.join("\n")}\n\nSitemap: ${sitemapUrl}\n`;
}
