/** One function per way of reaching someone. Each sends one message or throws with a reason safe to store. */
export type { OutgoingMessage } from "./message.js";
export { emailBody, sendEmail, sendEmailChannel, sendSeamailer, sendSes, sendSmtp } from "./email.js";
export { sendSlack } from "./slack.js";
export { sendTelegram, TELEGRAM_MAX_LENGTH } from "./telegram.js";
export { sendWhatsApp } from "./whatsapp.js";
export { sendWebhook, sign } from "./webhook.js";
