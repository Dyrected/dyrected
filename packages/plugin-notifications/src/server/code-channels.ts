import type { Channel, NotificationsOptions } from "../shared/types.js";

export const CHANNEL_NAMES: Record<Channel, string> = {
  email: "Email",
  whatsapp: "WhatsApp",
  slack: "Slack",
  telegram: "Telegram",
  webhook: "Webhook",
};

const ORDER: Channel[] = ["email", "whatsapp", "slack", "telegram", "webhook"];

/** One channel set in `dyrected.config.ts`, with the name admins and rules know it by. */
export interface CodeChannel<T = Record<string, unknown>> {
  channel: Channel;
  name: string;
  settings: T;
}

/**
 * The channels set in code, each with a name. A type set once is named after the type unless you name it.
 * A type set more than once must name every entry, and no two channels can share a name.
 *
 * @returns The channels, and what is wrong with them in plain words.
 */
export function codeChannelsOf(options: NotificationsOptions): { channels: CodeChannel[]; problems: string[] } {
  const channels: CodeChannel[] = [];
  const problems: string[] = [];
  for (const channel of ORDER) {
    const value = options[channel] as ({ name?: string } & Record<string, unknown>) | Array<{ name?: string } & Record<string, unknown>> | undefined;
    if (!value) continue;
    const list = Array.isArray(value) ? value : [value];
    list.forEach((settings, index) => {
      const { name: given, ...rest } = settings;
      const named = typeof given === "string" ? given.trim() : "";
      if (!named && list.length > 1) problems.push(`\`${channel}\` has ${list.length} entries, so each needs a \`name\` (entry ${index + 1} has none).`);
      channels.push({ channel, name: named || CHANNEL_NAMES[channel], settings: rest });
    });
  }
  const seen = new Set<string>();
  for (const { name } of channels) {
    if (seen.has(name)) problems.push(`Two channels are called "${name}". Give each a different \`name\`.`);
    seen.add(name);
  }
  return { channels, problems };
}
