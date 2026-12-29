import { failure, fetchWithTimeout, plainText, type OutgoingMessage } from "./message.js";

/** The largest text Telegram accepts in one message. */
export const TELEGRAM_MAX_LENGTH = 4096;

export async function sendTelegram(message: OutgoingMessage, botToken: string): Promise<void> {
  const response = await fetchWithTimeout(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: message.to.trim(), text: plainText(message) }),
  });
  if (!response.ok) throw await failure("Telegram", response);
}

