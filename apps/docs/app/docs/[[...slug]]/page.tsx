import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { source } from "@/app/source";
import { DocsPageContent } from "@/components/docs-page-content";
import { DOCS_OVERVIEW_URL } from "@/lib/docs-urls";
import { isUnpublishedSlug, showUnpublished } from "@/lib/unpublished";

interface Props {
  params: Promise<{ slug?: string[] }>;
}

function getPublishedPage(slug: string[]) {
  if (isUnpublishedSlug(slug) && !showUnpublished) notFound();

  const page = source.getPage(slug);
  if (!page) notFound();
  return page;
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  if (!slug || slug.length === 0) redirect(DOCS_OVERVIEW_URL);

  return <DocsPageContent page={getPublishedPage(slug)} />;
}

export function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!slug || slug.length === 0) {
    return { alternates: { canonical: DOCS_OVERVIEW_URL } };
  }

  const page = getPublishedPage(slug);
  return {
    title: page.data.title,
    description: page.data.description,
    alternates: { canonical: page.url },
  };
}
