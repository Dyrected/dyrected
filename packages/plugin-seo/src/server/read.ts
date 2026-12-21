import type { ServerClient } from "@dyrected/core";

/** The one thing of the SDK client that these helpers need. */
interface SdkReader {
  find(collection: string, args: Record<string, unknown>): Promise<unknown>;
}

/**
 * Where documents are read from: a Server API client when your app hosts its own Dyrected, or an SDK client when
 * it talks to Dyrected over HTTP, for example on Dyrected Cloud.
 */
export type ContentSource = ServerClient<any> | SdkReader;

export interface Page {
  docs: Array<Record<string, unknown>>;
  hasNextPage: boolean;
}

/** One page of documents, read the same way through either kind of client. */
export async function readPage(source: ContentSource, slug: string, args: Record<string, unknown>): Promise<Page> {
  const result = typeof (source as SdkReader).find === "function"
    ? await (source as SdkReader).find(slug, args)
    : await (source as any).collection(slug).find(args);
  return result as Page;
}

/** True when a read failed because visitors may not read the collection. */
export function isDenied(error: unknown): boolean {
  const status = (error as { statusCode?: unknown } | null)?.statusCode;
  return status === 401 || status === 403;
}
