import type { Metadata } from "next";
import { loadSeoSettings } from "@dyrected/plugin-seo";
import { seo } from "@/lib/seo";
import { server } from "@/lib/dyrected-server";
import { PageBlocks, type PageBlock } from "@/components/PageBlocks";
import fallbackHomeContent from "./home-content.json";
import HomePageClient from "./home-page-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type HomeContent = typeof fallbackHomeContent;
type LayoutBlock = PageBlock;
type PageDocument = {
  hero?: HomeContent["hero"];
  layout?: LayoutBlock[];
};

async function fetchHomePage(): Promise<PageDocument | undefined> {
  try {
    const result = await server.collection("pages").find({
      where: { slug: { equals: "home" } },
      limit: 1,
      depth: 1,
    });
    return result.docs[0] as PageDocument | undefined;
  } catch (error) {
    console.error("Failed to fetch home content from Dyrected:", error);
    return undefined;
  }
}

/** Title, description, share card and robots come from the page's "SEO and social" fields. */
export async function generateMetadata(): Promise<Metadata> {
  const page = await fetchHomePage();
  // The site settings editors save under "SEO settings" fill in whatever the page leaves empty.
  return seo.next("pages", page, { settings: await loadSeoSettings(server) });
}

export default async function Home() {
  const page = await fetchHomePage();
  const homeContent = page ? pageToHomeContent(page) : fallbackHomeContent;
  const formBlocks = Array.isArray(page?.layout)
    ? page.layout.filter((block) => block.blockType === "form-builder_form")
    : [];
  const settings = await loadSeoSettings(server);
  return (
    <>
      {/* Structured data for search engines: the organisation, the website and the page itself. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: seo.jsonLdScript("pages", page, { settings }) }} />
      <HomePageClient homeContent={homeContent} />
      {formBlocks.length > 0 && <PageBlocks blocks={formBlocks} />}
    </>
  );
}

function pageToHomeContent(page: PageDocument): HomeContent {
  const blocks = Array.isArray(page.layout) ? page.layout : [];

  return {
    ...fallbackHomeContent,
    hero: page.hero ?? fallbackHomeContent.hero,
    simulator: normalizeSimulator(blockByType(blocks, "timelineSimulator")),
    howItWorks: blockByType(blocks, "steps") ?? fallbackHomeContent.howItWorks,
    featuredAssessment: blockByType(blocks, "featuredAssessment") ?? fallbackHomeContent.featuredAssessment,
    testimonials: blockByType(blocks, "testimonials") ?? fallbackHomeContent.testimonials,
    finalCta: blockByType(blocks, "finalCta") ?? fallbackHomeContent.finalCta,
  };
}

function normalizeSimulator(block: HomeContent["simulator"] | undefined): HomeContent["simulator"] {
  if (!block) return fallbackHomeContent.simulator;

  return {
    ...block,
    sliderLabels: normalizeLabelArray(block.sliderLabels),
    statLabels: normalizeLabelArray(block.statLabels),
  };
}

function normalizeLabelArray(items: unknown): string[] {
  if (!Array.isArray(items)) return [];

  return items
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object" && "label" in item && typeof item.label === "string") {
        return item.label;
      }
      return null;
    })
    .filter((item): item is string => Boolean(item));
}

function blockByType<T>(blocks: LayoutBlock[], blockType: string): T | undefined {
  const block = blocks.find((item) => item.blockType === blockType);
  if (!block) return undefined;

  const content = { ...block };
  delete content.blockType;
  return content as T;
}
