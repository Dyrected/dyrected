import { buildRobotsTxt } from "@dyrected/plugin-seo";
import { seoOptions } from "../../../seo-options";

export async function GET() {
  const text = buildRobotsTxt({ disallow: ["/admin", "/dyrected"] }, `${seoOptions.siteUrl}/sitemap.xml`);
  return new Response(text, { headers: { "content-type": "text/plain" } });
}
