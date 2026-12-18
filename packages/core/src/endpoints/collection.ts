import type { CollectionConfig } from "../types/index.js";

/** The hidden collection that remembers which deliveries an endpoint has handled. */
export const ENDPOINT_DELIVERIES_COLLECTION = "__endpoint_deliveries";

/** How long a delivery is remembered. */
export const DELIVERY_TTL_MS = 24 * 60 * 60 * 1000;
export const ENDPOINT_DELIVERIES_COLLECTION_CONFIG: CollectionConfig = {
  slug: ENDPOINT_DELIVERIES_COLLECTION,
  labels: { singular: "Endpoint delivery", plural: "Endpoint deliveries" },
  fields: [
    { name: "endpoint", type: "text", required: true },
    { name: "state", type: "text", required: true },
    { name: "leaseUntil", type: "number" },
    { name: "expiresAt", type: "number" },
    { name: "status", type: "number" },
    { name: "contentType", type: "text" },
    { name: "body", type: "textarea" },
  ],
  access: {
    read: ({ user }) => !!user?.roles?.includes("admin"),
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  admin: { hidden: true },
};

