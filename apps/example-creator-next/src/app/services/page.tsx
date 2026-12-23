import type { Metadata } from "next";
import { loadSeoSettings } from "@dyrected/plugin-seo";
import { seo } from "@/lib/seo";
import { server } from "@/lib/dyrected-server";
import { PageBlocks, PageHero, type PageBlock } from "@/components/PageBlocks";
import servicesContent from "./services-content.json";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type PageDocument = {
  title?: string;
  hero?: Record<string, any>;
  layout?: PageBlock[];
};

const fallbackBlocks: PageBlock[] = [
  {
    blockType: "serviceCopy",
    serviceGrid: servicesContent.serviceGrid,
    warningCallout: servicesContent.warningCallout,
  },
];

async function getServicesPage(): Promise<PageDocument | undefined> {
  try {
    const result = await server.collection("pages").find({
      where: { slug: { equals: "services" } },
      limit: 1,
      depth: 1,
    });
    return result.docs[0] as PageDocument | undefined;
  } catch (error) {
    console.error("Failed to fetch services page from Dyrected:", error);
    return undefined;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  try {
    const page = await getServicesPage();
    if (!page) return { title: "Services" };
    return seo.next("pages", page, { settings: await loadSeoSettings(server) });
  } catch {
    return { title: "Services" };
  }
}

export default async function Services() {
  const page = await getServicesPage();
  const settings = page ? await loadSeoSettings(server) : undefined;
  const hero = page?.hero ?? servicesContent.hero;
  const blocks = Array.isArray(page?.layout) && page.layout.length > 0 ? page.layout : fallbackBlocks;

  return (
    <div className="flex flex-col w-full bg-background pb-16">
      {page && settings && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: seo.jsonLdScript("pages", page, { settings }) }}
        />
      )}
      <PageHero hero={hero} title={page?.title ?? "Services"} />
      <PageBlocks blocks={blocks} />
    </div>
  );
}
