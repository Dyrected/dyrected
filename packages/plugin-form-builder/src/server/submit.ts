import type { ServerClient } from "@dyrected/core";
import { FORMS, SUBMISSIONS, type FormField, type SubmissionErrorCode, type SubmissionResult } from "../shared/types.js";
import { validateSubmission } from "../shared/validate.js";
import type { CaptchaProvider } from "./captcha.js";
import { FileRejected, storeSubmissionFiles } from "./files.js";
import type { FormBuilderOptions, SubmissionEvent } from "./options.js";

/** How old a signed submission may be. A longer gap means it was held back and replayed, or the clocks disagree. */
export const MAX_AGE_SECONDS = 300;
const DEFAULT_RATE = { max: 5, windowSeconds: 600 };
const MAX_KEY_LENGTH = 100;

export interface SubmitDeps {
  server: ServerClient;
  logger: SubmissionEvent["logger"];
  options: FormBuilderOptions;
  /** Looks up the captcha provider's secret. Only called when a form asks for a captcha. */
  captchaSecret?: () => Promise<string>;
  /** Mixed into the visitor hash so an address cannot be guessed from it. */
  salt: string;
  /** Seconds since 1970. Tests pass their own. */
  now?: () => number;
}

interface StoredForm {
  id: string;
  slug: string;
  name: string;
  enabled?: boolean;
  fields: FormField[];
  captcha?: boolean;
  successMessage?: string;
  redirectUrl?: string;
}

const fail = (code: SubmissionErrorCode, message: string, fields?: Record<string, string>): SubmissionResult => ({ ok: false, code, message, ...(fields ? { fields } : {}) });

/** Hashes a visitor's address with the salt, so submissions can be counted per visitor without storing the address. */
export async function visitorHash(ip: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}|${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Removes the library files a submission made, for when the submission itself could not be saved. */
async function removeFiles(deps: SubmitDeps, fields: readonly FormField[], stored: Record<string, unknown>) {
  const collection = deps.options.uploads ?? "media";
  for (const field of fields) {
    if (field.type !== "file" || !Array.isArray(stored[field.name])) continue;
    for (const id of stored[field.name] as string[]) {
      await deps.server.collection(collection).delete(id, { permanent: true }).catch((error) => deps.logger.error(`Could not remove the file ${id}.`, error));
    }
  }
}

/** Reads the shape of a request without trusting it. Returns `undefined` for anything that is not a submission. */
export function readSubmission(body: unknown): { form: string; values: Record<string, unknown>; key: string; captchaToken?: string; website?: string; ip?: string; timestamp: number } | undefined {
  if (!body || typeof body !== "object") return undefined;
  const record = body as Record<string, unknown>;
  const { form, values, key, timestamp, captchaToken, website, ip } = record;
  if (typeof form !== "string" || form === "" || form.length > 100) return undefined;
  if (!values || typeof values !== "object" || Array.isArray(values)) return undefined;
  if (typeof key !== "string" || key === "" || key.length > MAX_KEY_LENGTH) return undefined;
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return undefined;
  return {
    form,
    values: values as Record<string, unknown>,
    key,
    timestamp,
    captchaToken: typeof captchaToken === "string" ? captchaToken : undefined,
    website: typeof website === "string" ? website : undefined,
    ip: typeof ip === "string" && ip.length <= 100 ? ip : undefined,
  };
}

/**
 * Takes one signed submission from the website's server and either stores it or says why not.
 *
 * Checks run cheapest first, and the captcha runs after the answers are valid, because a captcha answer works once
 * and a visitor who mistyped an email should not have to solve it again.
 */
export async function processSubmission(deps: SubmitDeps, body: unknown): Promise<SubmissionResult> {
  const input = readSubmission(body);
  if (!input) return fail("invalid", "This does not look like a form submission.");

  const now = (deps.now ?? (() => Math.floor(Date.now() / 1000)))();
  if (Math.abs(now - input.timestamp) > MAX_AGE_SECONDS) return fail("stale", "This submission took too long to arrive. Please send it again.");

  const { docs } = await deps.server.collection(FORMS).find({ where: { slug: { equals: input.form } }, limit: 1, depth: 0 });
  const form = docs[0] as unknown as StoredForm | undefined;
  if (!form) return fail("not-found", "This form does not exist.");
  if (form.enabled === false) return fail("closed", "This form is not accepting answers right now.");

  // A person never sees the decoy field. A bot that fills every input does. It is told it worked, so it does not adapt.
  if (input.website) return { ok: true, message: form.successMessage ?? "Thank you." };

  const visitor = input.ip ? await visitorHash(input.ip, deps.salt) : undefined;
  const rate = deps.options.rateLimit === false ? undefined : { ...DEFAULT_RATE, ...deps.options.rateLimit };
  if (rate && visitor) {
    const since = new Date((now - rate.windowSeconds) * 1000).toISOString();
    const recent = await deps.server.collection(SUBMISSIONS).find({ where: { visitor: { equals: visitor }, form: { equals: form.id }, createdAt: { greater_than_equal: since } }, limit: rate.max, depth: 0 });
    if (recent.docs.length >= rate.max) return fail("rate-limited", "You have sent this form several times in a row. Please wait a little and try again.");
  }

  const { values, errors } = validateSubmission(form.fields ?? [], input.values);
  if (Object.keys(errors).length > 0) return fail("invalid", "Please fix the highlighted answers.", errors);

  const provider: CaptchaProvider | undefined = deps.options.captcha;
  if (form.captcha && provider) {
    if (!input.captchaToken) return fail("captcha", "Please complete the check that you are human.");
    let passed = false;
    try {
      passed = await provider.verify({ token: input.captchaToken, secret: await deps.captchaSecret!(), ip: input.ip });
    } catch (error) {
      deps.logger.error("The captcha provider could not be reached or its secret could not be read.", error);
    }
    if (!passed) return fail("captcha", "We could not confirm you are human. Please try the check again.");
  }

  let stored: Record<string, unknown>;
  try {
    stored = await storeSubmissionFiles({
      server: deps.server,
      collection: deps.options.uploads ?? "media",
      formName: form.name,
      fields: form.fields ?? [],
      values,
      log: (message, error) => deps.logger.error(message, error),
    });
  } catch (error) {
    if (error instanceof FileRejected) return fail("invalid", error.message);
    deps.logger.error(`A file from a "${form.slug}" submission could not be stored. Check that "${deps.options.uploads ?? "media"}" lets the form builder create files.`, error);
    return fail("unavailable", "We could not store your file. Please try again in a moment.");
  }

  let submission;
  try {
    submission = await deps.server.collection(SUBMISSIONS).create({ form: form.id, formName: form.name, data: stored, status: "new", visitor });
  } catch (error) {
    // Nothing links to the files now, so they would sit in the library for good.
    await removeFiles(deps, form.fields ?? [], stored);
    throw error;
  }

  if (deps.options.onSubmit) {
    try {
      await deps.options.onSubmit({
        form: { id: form.id, slug: form.slug, name: form.name, fields: form.fields },
        submission: { id: submission.id, values: stored },
        server: deps.server,
        logger: deps.logger,
      });
    } catch (error) {
      // The answers are saved, so the visitor is told it worked; the owner sees this in the logs.
      deps.logger.error(`onSubmit failed for a "${form.slug}" submission (${submission.id}).`, error);
    }
  }

  return { ok: true, message: form.successMessage ?? "Thank you. We received your answers.", ...(form.redirectUrl ? { redirectUrl: form.redirectUrl } : {}) };
}
