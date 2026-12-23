import type { MetadataRoute } from "next";
import { sitemapEntries } from "@dyrected/plugin-seo";
import { server } from "@/lib/dyrected-server";
import { seoOptions } from "../../seo-options";

// Rebuilt at most once an hour, so a crawler does not read the database on every visit.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return sitemapEntries(server, seoOptions);
}
