import { describe, expect, it } from "vitest";
import { explainFailure } from "../../src/admin/tabs/activity/explain.js";

describe("explaining a failure", () => {
  it.each([
    ["Resend answered 401: bad key", /refused our login/, true],
    ["SMTP server smtp.example.com refused the message: Invalid login: 535 Authentication failed", /refused our login/, true],
    ['There is no webhook channel called "Support", or it is switched off. Check the Channels tab', /not connected/, true],
    ["The webhook channel is not set up.", /not connected/, true],
    ['Sending by SMTP needs the "nodemailer" package. Install it in your app', /one more piece installed/, true],
    ["The recipient is empty. Enter a label for the receiver", /nobody to send this to/, false],
    ["connect ECONNREFUSED 127.0.0.1:587", /could not reach/, false],
    ["Telegram answered 502: bad gateway", /could not reach/, false],
  ])("says %s in plain words", (raw, pattern, needsDeveloper) => {
    const result = explainFailure(raw);
    expect(result.summary).toMatch(pattern);
    expect(result.needsDeveloper).toBe(needsDeveloper);
  });

  it("stays calm about anything it does not know, and never repeats the raw text", () => {
    const result = explainFailure("Kaboom 42");
    expect(result.summary).toMatch(/Something went wrong/);
    expect(result.summary).not.toContain("Kaboom");
  });
});
