import { gzipSync } from "node:zlib";
import { createSearchAPI } from "fumadocs-core/search/server";
import { buildSearchIndexes } from "@/lib/search-index";

export const revalidate = false;

const { staticGET } = createSearchAPI("advanced", {
  indexes: buildSearchIndexes(),
});

/**
 * The whole-site search index, prerendered at build time and downloaded once by
 * the search dialog.
 *
 * It is stored gzipped because the plain JSON is over 20 MB. The deploy hands
 * this file to nginx as it is (see scripts/prepare-static.mjs), and browsers
 * decompress it transparently.
 */
export async function GET() {
  const index = await (await staticGET()).arrayBuffer();

  return new Response(new Uint8Array(gzipSync(Buffer.from(index))), {
    headers: {
      "Content-Type": "application/json",
      "Content-Encoding": "gzip",
    },
  });
}
