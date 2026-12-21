import { buildSitemapXml, sitemapEntries } from "@dyrected/plugin-seo";
import { server } from "@/lib/dyrected-server";
import { seoOptions } from "../../../seo-options";

export const dynamic = "force-dynamic";

export async function GET() {
  const xml = buildSitemapXml(await sitemapEntries(server, seoOptions));
  return new Response(xml, { headers: { "content-type": "application/xml" } });
}
