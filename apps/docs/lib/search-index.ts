import { source } from "@/app/source";
import { isUnpublishedUrl, showUnpublished } from "@/lib/unpublished";

export function buildSearchIndexes() {
  return source
    .getPages()
    .filter((page) => showUnpublished || !isUnpublishedUrl(page.url))
    .map((page) => ({
      title: page.data.title,
      description: page.data.description,
      url: page.url,
      id: page.url,
      structuredData: page.data.structuredData,
    }));
}
