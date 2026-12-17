import type { Channel } from "../types.js";
import { CHANNELS_ORDER, CHANNEL_LABELS } from "./kit.js";
import type { FieldInfo } from "./condition.js";

export const MESSAGES = "notifications_messages";
export const CHANNELS = "notifications_channels";
export const RULES = "notifications_rules";
/** Shown in place of a stored secret. Must match the server's mask. */
export const SECRET_MASK = "••••••••";

export type Doc = Record<string, any>;

/** What the page knows about how the plugin is set up. */
export interface Setup {
  /** Whether admins can write rules and set up channels here (`manageInAdmin`). */
  managed: boolean;
  /** Channels set in `dyrected.config.ts`. They cannot be edited here. */
  codeChannels: Channel[];
  canStoreSecrets: boolean;
  /** Collections a rule can watch, with their fields for the template helper. */
  collections: Array<{ slug: string; fields: FieldInfo[] }>;
  /** Channels an admin saved. */
  stored: Doc[];
}

export async function loadSetup(client: any): Promise<Setup> {
  const schemas = await client.getSchemas();
  const all: any[] = schemas?.collections ?? [];
  const channels = all.find((collection) => collection.slug === CHANNELS);
  if (!channels) return { managed: false, codeChannels: [], canStoreSecrets: false, collections: [], stored: [] };
  const capabilities = (channels.fields?.find((field: any) => field.name === "capabilities")?.defaultValue ?? {}) as {
    codeChannels?: Channel[];
    canStoreSecrets?: boolean;
    collections?: string[];
  };
  const stored = (await client.find(CHANNELS, { limit: 20, depth: 0 })).docs as Doc[];
  return {
    managed: true,
    codeChannels: capabilities.codeChannels ?? [],
    canStoreSecrets: !!capabilities.canStoreSecrets,
    collections: (capabilities.collections ?? []).map((slug) => ({
      slug,
      fields: ((all.find((collection) => collection.slug === slug)?.fields ?? []) as Array<{ name?: string; type?: string }>).flatMap((field) =>
        field.name ? [{ name: field.name, type: field.type }] : [],
      ),
    })),
    stored,
  };
}

/** The channels a message can be sent through right now: set in code, or saved and switched on here. */
export function usableChannels(setup: Setup): Array<{ value: Channel; label: string }> {
  const live = new Set<Channel>(setup.codeChannels);
  for (const doc of setup.stored) if (doc.enabled !== false) live.add(doc.channel);
  return CHANNELS_ORDER.filter((channel) => live.has(channel)).map((channel) => ({ value: channel, label: CHANNEL_LABELS[channel] }));
}

export function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
