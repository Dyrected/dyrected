import { loadSeoSettings } from "@dyrected/plugin-seo";
import { server } from "@/lib/dyrected-server";
import { seo } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function GET() {
  // Editors can switch on "Block search engines" or add paths in the SEO settings, so robots.txt reads them.
  return new Response(seo.robotsTxt(await loadSeoSettings(server)), { headers: { "content-type": "text/plain" } });
}
