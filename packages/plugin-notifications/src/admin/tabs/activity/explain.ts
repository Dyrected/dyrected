/** A failure said in plain words, with what to do about it and who can do it. */
export interface Explanation {
  summary: string;
  /** Whether this needs a developer, so the page can say so instead of leaving someone stuck. */
  needsDeveloper: boolean;
}

const RULES: Array<[RegExp, Explanation]> = [
  [/no .* channel called|channel is not set up|not set up|switched off/i, { summary: "This way of sending is not connected, or it is switched off. Ask your developer to connect it.", needsDeveloper: true }],
  [/needs the "?nodemailer"? package/i, { summary: "Email is set up in a way that needs one more piece installed. Ask your developer.", needsDeveloper: true }],
  [/\b(401|403)\b|authentication|invalid login|unauthori[sz]ed|forbidden|invalid.*(key|token)|api key/i, { summary: "The service refused our login, so the key or password is probably wrong or expired. Ask your developer to check it.", needsDeveloper: true }],
  [/recipient is empty|label for the|valid email|email address|chat id|phone number|nobody to send/i, { summary: "There was nobody to send this to. Check that the rule's recipient is filled in, and that the document had an address.", needsDeveloper: false }],
  [/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timed? ?out|fetch failed|socket|network|5\d\d\b/i, { summary: "We could not reach the service. This often fixes itself, and it tries again on its own.", needsDeveloper: false }],
];

/** Reads a stored error and says what it means. Anything unrecognised gets a calm general line, and the original stays available. */
export function explainFailure(error: string): Explanation {
  for (const [pattern, explanation] of RULES) if (pattern.test(error)) return explanation;
  return { summary: "Something went wrong while sending this. It tries again on its own, or you can press Retry.", needsDeveloper: false };
}
