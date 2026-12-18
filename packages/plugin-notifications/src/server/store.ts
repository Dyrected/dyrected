import type { ServerClient } from "@dyrected/core";
import { decryptSecret, isEncrypted } from "./crypto.js";
import type { NotificationRule, RuleEvent } from "../shared/rules.js";
import type { Channel } from "../shared/types.js";

export const CHANNELS = "notifications_channels";
export const RULES = "notifications_rules";

/** What the browser sees in place of a stored secret. Saving it back leaves the secret as it was. */
export const SECRET_MASK = "••••••••";

/** One channel as an admin configured it. */
export interface StoredChannel {
  id: string;
  /** What admins call it, and what rules refer to. Unique, and fixed once saved. */
  name?: string;
  channel: Channel;
  enabled?: boolean;
  from?: string;
  /** Email only: the SMTP server. Without a host, the secret is a Resend API key. */
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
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
  destination?: string;
  to: string;
  subject?: string;
  body: string;
  format?: "text" | "html";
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
  return docs.map(({ name, collection, on, when, channel, destination, to, subject, body, format }) => ({
    name,
    collection,
    on,
    channel,
    to,
    body,
    ...(when ? { when } : {}),
    ...(destination ? { destination } : {}),
    ...(subject ? { subject } : {}),
    ...(format === "html" ? { format } : {}),
  }));
}

/**
 * The enabled channel a message should go through, with its secret decrypted, or `undefined` when there is none.
 * With a `destination` it is the channel of that name. Without one it is the oldest enabled channel of that type.
 */
export async function loadStoredChannel(
  server: ServerClient,
  channel: Channel,
  destination: string | undefined,
  encryptionKey: string | undefined,
): Promise<(Omit<StoredChannel, "secret"> & { secret?: string }) | undefined> {
  const where = destination ? { channel: { equals: channel }, name: { equals: destination } } : { channel: { equals: channel } };
  const { docs } = await table<StoredChannel>(server, CHANNELS).find({ where, sort: "createdAt", limit: 50, depth: 0 }, trusted);
  const doc = docs.find((candidate) => candidate.enabled !== false);
  if (!doc) return undefined;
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
