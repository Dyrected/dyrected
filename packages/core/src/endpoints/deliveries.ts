/**
 * Remembers which deliveries an endpoint has already handled, so a provider that sends the same event
 * twice (or at the same moment) runs the handler once.
 */
import { createHash } from "node:crypto";
import { DELIVERY_TTL_MS, ENDPOINT_DELIVERIES_COLLECTION, ENDPOINT_DELIVERIES_COLLECTION_CONFIG } from "./collection.js";
import type { DatabaseAdapter } from "../types/adapters.js";

/** How long a run may hold a claim before another delivery may take it over, in case the process died. */
const CLAIM_LEASE_MS = 60 * 1000;
/** Stored answers larger than this are not kept; a repeat gets the status without the body. */
export const MAX_STORED_RESPONSE_BYTES = 64 * 1024;

export interface StoredResponse {
  status: number;
  contentType?: string;
  body?: string;
}

export type ClaimResult =
  | { outcome: "claimed"; id: string }
  | { outcome: "replay"; response: StoredResponse }
  | { outcome: "in-progress" };

const deliveryId = (endpoint: string, key: string) =>
  createHash("sha256").update(`${endpoint}\0${key}`).digest("hex");

export function createDeliveryStore(db: DatabaseAdapter) {
  const readyFor = new WeakSet<object>();
  let ready: Promise<void> | undefined;
  const ensureReady = () => {
    if (readyFor.has(db)) return Promise.resolve();
    ready ??= Promise.resolve(db.sync?.([ENDPOINT_DELIVERIES_COLLECTION_CONFIG], [])).then(
      () => void readyFor.add(db),
      (error) => {
        ready = undefined;
        throw error;
      },
    );
    return ready;
  };

  const row = (id: string) => db.findOne({ collection: ENDPOINT_DELIVERIES_COLLECTION, id });
  const remove = (id: string) =>
    db.delete({ collection: ENDPOINT_DELIVERIES_COLLECTION, id }).catch(() => undefined);

  async function tryClaim(endpoint: string, id: string, now: number): Promise<boolean> {
    try {
      await db.create({
        collection: ENDPOINT_DELIVERIES_COLLECTION,
        data: { id, endpoint, state: "processing", leaseUntil: now + CLAIM_LEASE_MS, expiresAt: now + DELIVERY_TTL_MS },
      });
      return true;
    } catch (error) {
      // Another delivery created it first. Anything that is not a clash is a real error.
      if (await row(id)) return false;
      throw error;
    }
  }

  return {
    /**
     * Claims a delivery for this run. The first delivery wins; a repeat after it finished gets its answer
     * back; a repeat while it is still running is asked to come back.
     */
    async claim(endpoint: string, key: string, now = Date.now()): Promise<ClaimResult> {
      await ensureReady();
      const id = deliveryId(endpoint, key);
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (await tryClaim(endpoint, id, now)) return { outcome: "claimed", id };
        const existing = await row(id);
        if (!existing) continue;
        const expired = Number(existing.expiresAt) < now;
        const abandoned = existing.state === "processing" && Number(existing.leaseUntil) < now;
        if (expired || abandoned) {
          await remove(id);
          continue;
        }
        if (existing.state === "done") {
          return {
            outcome: "replay",
            response: {
              status: Number(existing.status),
              contentType: (existing.contentType as string | null) ?? undefined,
              body: (existing.body as string | null) ?? undefined,
            },
          };
        }
        return { outcome: "in-progress" };
      }
      return { outcome: "in-progress" };
    },

    /** Keeps the answer, so a repeat gets it back. */
    async complete(id: string, response: StoredResponse): Promise<void> {
      const body = response.body !== undefined && Buffer.byteLength(response.body) <= MAX_STORED_RESPONSE_BYTES ? response.body : null;
      await db.update({
        collection: ENDPOINT_DELIVERIES_COLLECTION,
        id,
        data: { state: "done", status: response.status, contentType: response.contentType ?? null, body, leaseUntil: 0 },
      });
    },

    /** Forgets the claim, so the provider's retry runs the handler again. */
    release: remove,
  };
}

export type DeliveryStore = ReturnType<typeof createDeliveryStore>;
