/**
 * Seeds `initialData` one row at a time, for collections that set `initialDataKey`.
 *
 * Each key is recorded in the `__seeds` ledger once its document exists, so a row is created
 * only once: editors can change or delete it and it is not brought back.
 */
import type { CollectionConfig, DatabaseAdapter } from "../types/index.js";

export const SEED_LEDGER_COLLECTION = "__seeds";

export const SEED_LEDGER_COLLECTION_CONFIG: CollectionConfig = {
  slug: SEED_LEDGER_COLLECTION,
  labels: { singular: "Seed record", plural: "Seed records" },
  fields: [
    { name: "collection", type: "text", required: true },
    { name: "key", type: "text", required: true },
    { name: "status", type: "text", required: true },
    { name: "claimedAt", type: "number", required: true },
  ],
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  admin: { hidden: true },
};

/** A claim older than this belongs to a process that stopped half way, so another may take it over. */
const STALE_CLAIM_MS = 60_000;

type Row = Readonly<Record<string, unknown>>;

interface LedgerEntry {
  status: "claimed" | "done";
  claimedAt: number;
}

export interface KeyedSeedDeps {
  db: DatabaseAdapter;
  /** Creates one document the way any other create does, with defaults and hooks. */
  create: (row: Row) => Promise<unknown>;
  onError: (key: string, error: unknown) => void;
  now?: () => number;
}

/** Throws when a collection's keyed rows cannot be told apart. */
export function assertValidKeyedSeed(collection: CollectionConfig): void {
  const field = collection.initialDataKey;
  if (!field) return;

  const seen = new Set<string>();
  for (const [index, row] of (collection.initialData ?? []).entries()) {
    const value = (row as Row)[field];
    if (typeof value !== "string" || value === "") {
      throw new Error(`Collection "${collection.slug}": initialData[${index}] needs a text value in "${field}", its initialDataKey.`);
    }
    if (seen.has(value)) {
      throw new Error(`Collection "${collection.slug}": two initialData rows have "${field}" set to "${value}".`);
    }
    seen.add(value);
  }
}

/** Creates the document for one row if it was never created. Returns `false` when it should be checked again. */
async function seedRow(collection: CollectionConfig, field: string, row: Row, deps: KeyedSeedDeps): Promise<boolean> {
  const { db } = deps;
  const now = (deps.now ?? Date.now)();
  const key = String(row[field]);
  const id = `${collection.slug}:${key}`;
  const readEntry = () => db.findOne({ collection: SEED_LEDGER_COLLECTION, id }) as Promise<LedgerEntry | null>;
  const finish = () => db.update({ collection: SEED_LEDGER_COLLECTION, id, data: { status: "done" } });

  const entry = await readEntry();
  if (entry?.status === "done") return true;
  if (entry && now - entry.claimedAt < STALE_CLAIM_MS) return false;

  const claim = { collection: collection.slug, key, status: "claimed", claimedAt: now };
  try {
    if (entry) await db.update({ collection: SEED_LEDGER_COLLECTION, id, data: claim });
    else await db.create({ collection: SEED_LEDGER_COLLECTION, data: { id, ...claim } });
  } catch (error) {
    // Another process claimed it between the read and the write.
    if (await readEntry()) return false;
    throw error;
  }

  try {
    const existing = await db.find({ collection: collection.slug, where: { [field]: { equals: key } }, limit: 1, fields: collection.fields });
    if (existing.total === 0) await deps.create(row);
  } catch (error) {
    await db.delete({ collection: SEED_LEDGER_COLLECTION, id });
    deps.onError(key, error);
    return false;
  }

  await finish();
  return true;
}

/** The keys that need no more work. */
async function readDoneKeys(collection: CollectionConfig, keys: string[], db: DatabaseAdapter): Promise<Set<string>> {
  const { docs } = await db.find({
    collection: SEED_LEDGER_COLLECTION,
    where: { collection: { equals: collection.slug }, key: { in: keys } },
    limit: keys.length,
    fields: SEED_LEDGER_COLLECTION_CONFIG.fields,
  });
  return new Set(docs.filter((entry) => entry.status === "done").map((entry) => String(entry.key)));
}

/** Rows already known to be seeded. Keyed by the config object, so two projects sharing a process never share it. */
const settled = new WeakMap<CollectionConfig, WeakMap<DatabaseAdapter, Promise<boolean>>>();

/** Makes sure every keyed row has been created. A failure is reported and retried later; it never fails the read. */
export async function ensureKeyedSeeds(collection: CollectionConfig, deps: KeyedSeedDeps): Promise<void> {
  const field = collection.initialDataKey;
  const rows = collection.initialData as readonly Row[] | undefined;
  if (!field || !rows?.length) return;

  let byDatabase = settled.get(collection);
  if (!byDatabase) settled.set(collection, (byDatabase = new WeakMap()));

  let pending = byDatabase.get(deps.db);
  if (!pending) {
    pending = (async () => {
      // One query for every row, because a host that rebuilds the config per request never hits the cache above.
      const done = await readDoneKeys(collection, rows.map((row) => String(row[field])), deps.db);
      let complete = true;
      // One at a time, so documents are created in the order they are declared.
      for (const row of rows) {
        if (!done.has(String(row[field]))) complete = (await seedRow(collection, field, row, deps)) && complete;
      }
      return complete;
    })().catch((error) => {
      deps.onError("*", error);
      return false;
    });
    byDatabase.set(deps.db, pending);
  }

  if (!(await pending) && byDatabase.get(deps.db) === pending) byDatabase.delete(deps.db);
}
