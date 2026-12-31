import type { DyrectedConfig } from "../types/index.js";
import { getConfigLogger } from "../observability.js";
import { MCP_LOGS_COLLECTION } from "./collections.js";

const RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const PRUNE_EVERY_MS = 60 * 60 * 1000;
let prunedAt = 0;

export interface ActivityEntry {
  projectId: string;
  tokenId: string;
  tokenName: string;
  clientName?: string;
  tool: string;
  target?: string;
  documentId?: string;
  /** `"ok"`, or the error code. */
  outcome: string;
}

async function prune(config: DyrectedConfig) {
  if (Date.now() - prunedAt < PRUNE_EVERY_MS) return;
  prunedAt = Date.now();
  const old = await config.db!.find({
    collection: MCP_LOGS_COLLECTION,
    where: { timestamp: { less_than: Date.now() - RETENTION_MS } },
    limit: 500,
  });
  for (const row of old.docs as Array<{ id: string }>) await config.db!.delete({ collection: MCP_LOGS_COLLECTION, id: row.id });
}

/** Records that an agent changed something. Never document values. A failure here never fails the call. */
export async function logActivity(config: DyrectedConfig, entry: ActivityEntry): Promise<void> {
  try {
    await config.db!.create({ collection: MCP_LOGS_COLLECTION, data: { ...entry, timestamp: Date.now() } });
    await prune(config);
  } catch (err) {
    getConfigLogger(config, "mcp").warn({ err, msg: "Failed to record MCP activity", tool: entry.tool });
  }
}
