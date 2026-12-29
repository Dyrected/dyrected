import { failure, fetchWithTimeout, plainText, type OutgoingMessage } from "./message.js";

export async function sendSlack(message: OutgoingMessage, webhookUrl: string): Promise<void> {
  // Slack's own bold. The URL is the credential, so it is never put in an error.
  const response = await fetchWithTimeout(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: plainText(message, (text) => `*${text}*`) }),
  });
  if (!response.ok) throw await failure("Slack", response);
}

