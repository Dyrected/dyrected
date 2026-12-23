import { createSearchAPI } from "fumadocs-core/search/server";
import { buildSearchIndexes } from "@/lib/search-index";

export const revalidate = false;

export const { staticGET: GET } = createSearchAPI("advanced", {
  indexes: buildSearchIndexes(),
});
