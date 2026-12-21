import { seo } from "@/lib/seo";

export async function GET() {
  return new Response(seo.robotsTxt(), { headers: { "content-type": "text/plain" } });
}
