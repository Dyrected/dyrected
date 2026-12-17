import type { ServerClient } from "@dyrected/core";
import { decryptSecret, isEncrypted } from "./crypto.js";
import type { NotificationRule, RuleEvent } from "./rules.js";
import type { Channel } from "./types.js";

export const CHANNELS = "notifications_channels";
export const RULES = "notifications_rules";

/** What the browser sees in place of a stored secret. Saving it back leaves the secret as it was. */
export const SECRET_MASK = "••••••••";

/** One channel as an admin configured it. */
export interface StoredChannel {
  id: string;
  channel: Channel;
  enabled?: boolean;
  from?: string;
  phoneNumberId?: string;
  url?: string;
  secret?: string;
}

/** A rule as an admin saved it. */
export interface StoredRule {
  id: string;
  name: string;
  enabled?: boolean;
  collection: string;
  on: RuleEvent;
  when?: string;
  channel: Channel;
  to: string;
  subject?: string;
  body: string;
}

const trusted = { overrideAccess: true };

interface Table<T> {
  find(args: Record<string, unknown>, call: object): Promise<{ docs: T[] }>;
}

function table<T>(server: ServerClient, slug: string): Table<T> {
  return server.collection(slug) as unknown as Table<T>;
}

/** The enabled rules an admin wrote, as plain rules the engine can run. */
export async function loadStoredRules(server: ServerClient): Promise<NotificationRule[]> {
  const { docs } = await table<StoredRule>(server, RULES).find({ where: { enabled: { equals: true } }, limit: 500, depth: 0 }, trusted);
  return docs.map(({ name, collection, on, when, channel, to, subject, body }) => ({
    name,
    collection,
    on,
    channel,
    to,
    body,
    ...(when ? { when } : {}),
    ...(subject ? { subject } : {}),
  }));
}

/** The enabled setting for one channel, with its secret decrypted, or `undefined` when an admin has not set it up. */
export async function loadStoredChannel(
  server: ServerClient,
  channel: Channel,
  encryptionKey: string | undefined,
): Promise<(Omit<StoredChannel, "secret"> & { secret?: string }) | undefined> {
  const { docs } = await table<StoredChannel>(server, CHANNELS).find({ where: { channel: { equals: channel } }, limit: 1, depth: 0 }, trusted);
  const doc = docs[0];
  if (!doc || doc.enabled === false) return undefined;
  if (!isEncrypted(doc.secret)) return doc;
  if (!encryptionKey) throw new Error("This channel has a stored secret, but the plugin has no encryptionKey to read it with.");
  return { ...doc, secret: await decryptSecret(doc.secret, encryptionKey) };
}

/** Keeps a short-lived copy of rules read from the database, so a busy site does not query on every write. */
export function cachedLoader<T>(load: () => Promise<T>, ttlMs: number, now: () => number = Date.now) {
  let value: { at: number; data: T } | undefined;
  return {
    async get(): Promise<T> {
      if (value && now() - value.at < ttlMs) return value.data;
      const data = await load();
      value = { at: now(), data };
      return data;
    },
    clear() {
      value = undefined;
    },
  };
}
