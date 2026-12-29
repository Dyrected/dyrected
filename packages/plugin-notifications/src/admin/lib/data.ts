import type { Channel, EmailTemplateSummary } from "../../shared/types.js";
import { CHANNELS_ORDER, CHANNEL_LABELS } from "../components/kit.js";
import type { FieldInfo } from "../tabs/rules/condition.js";

export const MESSAGES = "notifications_messages";
export const CHANNELS = "notifications_channels";
export const RULES = "notifications_rules";
export const EMAIL_TEMPLATES = "__email_templates";
/** Shown in place of a stored secret. Must match the server's mask. */
export const SECRET_MASK = "••••••••";

export type Doc = Record<string, any>;

/** A channel set in `dyrected.config.ts`, as the page is told about it. Never carries a secret. */
export interface CodeChannelInfo {
  channel: Channel;
  name: string;
  /** Something safe to show, such as the host a webhook posts to. */
  detail?: string;
}

/** A collection as the admin names it, so rules read "a new Booking" and not "bookings". */
export interface CollectionInfo {
  slug: string;
  /** One of them, for example "Booking". */
  label: string;
  /** Several, for example "Bookings". */
  plural: string;
  fields: FieldInfo[];
}

/** "blog-posts" as "Blog posts", for a collection that gives no label. */
const humanize = (slug: string): string => {
  const words = slug.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** What the page knows about how the plugin is set up. */
export interface Setup {
  /** Whether admins can write rules and set up channels here (`manageInAdmin`). */
  managed: boolean;
  /** Channels set in `dyrected.config.ts`. They cannot be edited here. */
  codeChannels: CodeChannelInfo[];
  canStoreSecrets: boolean;
  /** Whether to show the developer guide tab (`developerGuide`). */
  guide: boolean;
  /** Collections a rule can watch, with their fields for the template helper. */
  collections: CollectionInfo[];
  /** Channels an admin saved. */
  stored: Doc[];
  /** Whether `config.email.send` is configured as a fallback email transport. */
  hasCoreEmail: boolean;
  /** Whether `__email_templates` exists in this app. */
  hasEmailTemplates: boolean;
  /** Active email templates from `__email_templates`. */
  templates: EmailTemplateSummary[];
}

/** Reads a collection's labels and fields from its schema. */
function collectionInfo(slug: string, schema: any): CollectionInfo {
  const fields = ((schema?.fields ?? []) as Array<{ name?: string; type?: string; label?: unknown; options?: unknown }>).flatMap((field): FieldInfo[] => {
    if (!field.name) return [];
    const options = Array.isArray(field.options)
      ? field.options.flatMap((option: unknown) => {
          if (typeof option === "string") return [{ label: option, value: option }];
          const entry = option as { label?: unknown; value?: unknown };
          return typeof entry?.value === "string" ? [{ label: typeof entry.label === "string" ? entry.label : entry.value, value: entry.value }] : [];
        })
      : undefined;
    return [{ name: field.name, type: field.type, ...(typeof field.label === "string" ? { label: field.label } : {}), ...(options ? { options } : {}) }];
  });
  const singular = typeof schema?.labels?.singular === "string" ? schema.labels.singular : undefined;
  const plural = typeof schema?.labels?.plural === "string" ? schema.labels.plural : undefined;
  return { slug, label: singular ?? humanize(slug), plural: plural ?? humanize(slug), fields };
}

export async function loadSetup(client: any): Promise<Setup> {
  const schemas = await client.getSchemas();
  const all: any[] = schemas?.collections ?? [];
  const channels = all.find((collection) => collection.slug === CHANNELS);
  if (!channels) return { managed: false, codeChannels: [], canStoreSecrets: false, guide: false, collections: [], stored: [], hasCoreEmail: false, hasEmailTemplates: false, templates: [] };
  const capabilities = (channels.fields?.find((field: any) => field.name === "capabilities")?.defaultValue ?? {}) as {
    codeChannels?: CodeChannelInfo[];
    canStoreSecrets?: boolean;
    guide?: boolean;
    collections?: string[];
    hasCoreEmail?: boolean;
    hasEmailTemplates?: boolean;
  };
  const stored = (await client.find(CHANNELS, { limit: 100, sort: "createdAt", depth: 0 })).docs as Doc[];
  let templates: EmailTemplateSummary[] = [];
  if (capabilities.hasEmailTemplates || all.some((collection) => collection.slug === EMAIL_TEMPLATES)) {
    try {
      const result = await client.find(EMAIL_TEMPLATES, { where: { active: { equals: true } }, limit: 200, depth: 0 });
      templates = ((result?.docs ?? []) as Doc[]).map((doc) => ({
        id: String(doc.id ?? ""),
        purpose: String(doc.purpose ?? ""),
        collectionSlug: String(doc.collectionSlug ?? "*"),
        format: doc.format === "external_template" ? "external_template" : "html",
        ...(typeof doc.subject === "string" ? { subject: doc.subject } : {}),
        ...(typeof doc.rawHtml === "string" ? { rawHtml: doc.rawHtml } : {}),
        ...(doc.externalTemplateId !== undefined && doc.externalTemplateId !== null ? { externalTemplateId: String(doc.externalTemplateId) } : {}),
        active: doc.active !== false,
      }));
    } catch {
      templates = [];
    }
  }
  return {
    managed: true,
    codeChannels: capabilities.codeChannels ?? [],
    canStoreSecrets: !!capabilities.canStoreSecrets,
    guide: capabilities.guide !== false,
    collections: (capabilities.collections ?? []).map((slug) => collectionInfo(slug, all.find((collection) => collection.slug === slug))),
    stored,
    hasCoreEmail: !!capabilities.hasCoreEmail,
    hasEmailTemplates: !!capabilities.hasEmailTemplates || all.some((collection) => collection.slug === EMAIL_TEMPLATES),
    templates,
  };
}

/** One way to send a message: the channel set in code for a type, or one an admin saved and named. */
export interface Destination {
  /** Identifies this option in a select. */
  key: string;
  channel: Channel;
  /** The saved channel's name. Empty for the channel set in code. */
  destination?: string;
  label: string;
}

export const destinationKey = (channel: Channel, destination?: string): string => `${channel}:${destination ?? ""}`;

/** Everything a message can be sent through right now: set in code, or saved and switched on here. */
export function usableChannels(setup: Setup): Destination[] {
  const list: Destination[] = [];
  for (const channel of CHANNELS_ORDER) {
    for (const entry of setup.codeChannels) {
      if (entry.channel !== channel) continue;
      list.push({ key: destinationKey(channel, entry.name), channel, destination: entry.name, label: entry.name === CHANNEL_LABELS[channel] ? `${entry.name} (set in code)` : `${entry.name} · ${CHANNEL_LABELS[channel]} (set in code)` });
    }
    for (const doc of setup.stored) {
      if (doc.channel !== channel || doc.enabled === false) continue;
      const name: string | undefined = doc.name || undefined;
      list.push({ key: destinationKey(channel, name), channel, destination: name, label: name && name !== CHANNEL_LABELS[channel] ? `${name} · ${CHANNEL_LABELS[channel]}` : CHANNEL_LABELS[channel] });
    }
    if (channel === "email" && setup.hasCoreEmail && !setup.codeChannels.some((entry) => entry.channel === "email")) {
      list.push({ key: destinationKey("email", undefined), channel: "email", destination: undefined, label: "Email (config.email)" });
    }
  }
  return list;
}

/** Whether a rule that names this channel and destination has something to send through. An empty destination matches any of the type. */
export function isReady(list: Destination[], channel: Channel, destination?: string): boolean {
  return list.some((entry) => entry.channel === channel && (!destination || entry.destination === destination));
}

export function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
