import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadSeoSettings } from "@dyrected/plugin-seo";
import { seo } from "@/lib/seo";
import { server } from "@/lib/dyrected-server";
import { PageBlocks, PageHero, type PageBlock } from "@/components/PageBlocks";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type PageDocument = {
  title?: string;
  hero?: Record<string, any>;
  layout?: PageBlock[];
};

async function getPageBySlug(slug: string): Promise<PageDocument | undefined> {
  try {
    const result = await server.collection("pages").find({
      where: { slug: { equals: slug } },
      limit: 1,
      depth: 1,
    });
    return result.docs[0] as PageDocument | undefined;
  } catch (error) {
    console.error(`Failed to fetch page "${slug}" from Dyrected:`, error);
    return undefined;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPageBySlug(slug);
  if (!page) return {};
  try {
    return seo.next("pages", page, { settings: await loadSeoSettings(server) });
  } catch {
    return { title: page.title };
  }
}

export default async function DynamicCmsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = await getPageBySlug(slug);
  if (!page) {
    notFound();
  }

  const settings = await loadSeoSettings(server);
  const blocks = Array.isArray(page.layout) ? page.layout : [];

  return (
    <div className="flex flex-col w-full bg-background pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: seo.jsonLdScript("pages", page, { settings }) }}
      />
      <PageHero hero={page.hero} title={page.title} />
      <PageBlocks blocks={blocks} />
    </div>
  );
}
