import type { WhatsAppChannel } from "../../shared/types.js";
import { failure, fetchWithTimeout, plainBody, type OutgoingMessage } from "./message.js";

export async function sendWhatsApp(
  message: OutgoingMessage,
  options: WhatsAppChannel,
  token: string,
): Promise<void> {
  const response = await fetchWithTimeout(`https://graph.facebook.com/v21.0/${encodeURIComponent(options.phoneNumberId)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: message.to.replace(/[^\d]/g, ""),
      type: "text",
      text: { body: plainBody(message) },
    }),
  });
  if (!response.ok) throw await failure("WhatsApp", response);
}

