import type { Channel } from "./types.js";

/** The largest text Telegram accepts in one message. */
export const TELEGRAM_MAX_LENGTH = 4096;

/**
 * Says why a recipient cannot work for a channel, or `undefined` when it can. The same check runs when a
 * message is saved and when a rule builds one, so both give the reader the same words.
 */
export function recipientProblem(channel: Channel, to: unknown): string | undefined {
  const value = typeof to === "string" ? to.trim() : "";
  if (channel === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "Enter a valid email address.";
  if (channel === "whatsapp" && !/^\+?\d{7,15}$/.test(value.replace(/[\s-]/g, ""))) {
    return "Enter a phone number with country code, for example +2348012345678.";
  }
  if (channel === "slack" && value === "") return "Enter a label for the Slack channel, for example #alerts.";
  if (channel === "telegram" && !/^(-?\d{1,20}|@[A-Za-z][A-Za-z0-9_]{4,31})$/.test(value)) {
    return "Enter a Telegram chat ID such as 123456789, or a public channel such as @mychannel.";
  }
  if (channel === "webhook" && value === "") return "Enter a label for the receiver, for example the system it belongs to.";
  return undefined;
}

/** Telegram refuses long messages, so say so when the message is saved instead of failing every retry. */
export function lengthProblem(channel: Channel, subject: unknown, body: unknown): string | undefined {
  if (channel !== "telegram") return undefined;
  const length = (typeof subject === "string" && subject ? subject.length + 1 : 0) + (typeof body === "string" ? body.length : 0);
  return length > TELEGRAM_MAX_LENGTH ? `Telegram messages can be at most ${TELEGRAM_MAX_LENGTH} characters, and this one is ${length}.` : undefined;
}
