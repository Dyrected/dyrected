import type { CollectionConfig, DyrectedConfig } from "./index.js";

/** A collection loaded for one request, with the config it belongs to. */
export interface ResolvedCollection {
  config: DyrectedConfig;
  collection: CollectionConfig;
  /** The project the request was authorised for. */
  siteId: string;
}
