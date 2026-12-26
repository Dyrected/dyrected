import { defineEndpoint, definePlugin, hmacSignature, secretRef, ValidationError } from "@dyrected/core";
import type { Block, PluginOptionField, SecretRef } from "@dyrected/core";
import {
  DEFAULT_SECRET_NAME,
  FIELD_TYPES,
  FORM_BLOCK,
  FORMS,
  SIGNATURE_HEADER,
  SUBMISSIONS,
  SUBMIT_ENDPOINT,
  type SubmissionResult,
} from "../shared/types.js";
import { formProblems } from "../shared/validate.js";
import type { FormBuilderOptions } from "./options.js";
import { codeFormRows, isSafeRedirect, REDIRECT_PROBLEM, SLUG_PATTERN, SLUG_PROBLEM } from "./code-forms.js";
import { processSubmission, readSubmission } from "./submit.js";

export { customCaptcha, hcaptcha, recaptcha, turnstile } from "./captcha.js";
export type { CaptchaCheck, CaptchaProvider } from "./captcha.js";
export type { FormBuilderOptions, RateLimitOptions, SubmissionEvent } from "./options.js";
export type { CodeForm } from "./code-forms.js";
export { FORMS, FORM_BLOCK, SUBMISSIONS, SUBMIT_ENDPOINT, SIGNATURE_HEADER, DEFAULT_SECRET_NAME } from "../shared/types.js";
export type {
  FileUpload,
  FormField,
  FormFieldOption,
  FormFieldType,
  PublicCaptcha,
  PublicForm,
  SignedSubmission,
  SubmissionErrorCode,
  SubmissionInput,
  SubmissionResult,
  SubmissionStatus,
} from "../shared/types.js";
export { defaultValuesFor, formProblems, toCsv, toPublicForm, validateSubmission } from "../shared/validate.js";
export {
  createFormSubmitHandler,
  createNextSubmitHandler,
  createNuxtSubmitHandler,
  extractVisitorIp,
  forwardFormSubmission,
  signFormSubmission,
} from "./proxy.js";
export type { ForwardFormSubmissionArgs, SubmitHandlerOptions } from "./proxy.js";

const optionsSchema: PluginOptionField[] = [
  { name: "secretName", type: "text", label: "Name of the shared secret", ui: "secret-name", defaultValue: "FORM_BUILDER_SECRET", placeholder: "FORM_BUILDER_SECRET", description: "Project secret used to HMAC-verify incoming form submissions." },
  { name: "access", type: "text", label: "Who can build forms and read submissions", ui: "access", description: "Controls who can manage forms and read submitted entries in the admin." },
];

/**
 * Reusable page-builder block for picking a form created in the Form Builder.
 * `formBuilderPlugin()` attaches this to your `blocks` fields automatically; you can also import and place it inline.
 */
export const formBlock: Block = {
  slug: FORM_BLOCK,
  labels: { singular: "Form", plural: "Forms" },
  fields: [{ name: "form", type: "relationship", relationTo: FORMS, label: "Form", required: true }],
};

/** The HTTP status a failed submission is answered with. */
const STATUS = { invalid: 422, captcha: 400, "rate-limited": 429, "not-found": 404, closed: 410, stale: 400, unavailable: 503 } as const;

/**
 * The text mixed into each visitor hash. It is the shared secret when the app can read it, so the stored hashes cannot be
 * matched against a list of addresses. Without a secrets provider the hash still hides the address from a casual reader.
 */
async function visitorSalt(resolve: (value: string | SecretRef) => Promise<string>, secretName: string): Promise<string> {
  try {
    return await resolve(secretRef(secretName));
  } catch {
    return "form-builder";
  }
}

const slugFrom = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/**
 * Lets editors build forms in the admin, shows them on your site with a `FormBlock`, and keeps every answer.
 *
 * A visitor's browser never talks to Dyrected directly. It posts to a route on your own site, which signs the
 * submission and passes it to this plugin's endpoint. That keeps the signing secret on your server and lets the
 * plugin trust who it is talking to.
 *
 * @example
 * import { defineConfig } from "@dyrected/core";
 * import { formBuilderPlugin, turnstile } from "@dyrected/plugin-form-builder";
 *
 * export default defineConfig({
 *   collections: [],
 *   globals: [],
 *   plugins: [
 *     formBuilderPlugin({
 *       captcha: turnstile({ siteKey: process.env.TURNSTILE_SITE_KEY!, secret: process.env.TURNSTILE_SECRET! }),
 *     }),
 *   ],
 * });
 */
export const formBuilderPlugin = definePlugin<FormBuilderOptions>((options) => {
  const secretName = options.secretName ?? DEFAULT_SECRET_NAME;
  const staff = options.access ?? "user != null && user.service == null";
  // The submit endpoint acts as a service actor with this name. It may read and create submissions, and nothing else.
  const submitter = `user != null && user.service == '${SUBMIT_ENDPOINT}'`;
  const captcha = options.captcha;
  const codeForms = codeFormRows(options.forms ?? []);

  return {
    name: "form-builder",
    pluginApi: 1,
    requires: { core: "^2.33.0" },
    optionsSchema,
    codeOptions: ["forms", "captcha", "rateLimit", "onSubmit", "uploads", "blocks"],
    adminEntry: "@dyrected/plugin-form-builder/admin",
    permissions: {
      egress: captcha?.egress ?? [],
      collections: { read: [FORMS, SUBMISSIONS], write: [FORMS, SUBMISSIONS] },
      secrets: [secretName, ...(captcha && typeof captcha.secret === "object" ? [captcha.secret.$secret] : [])],
      endpoints: [SUBMIT_ENDPOINT],
    },
    config: (config, ctx) => {
      // Built here, not at module load, so it can look secrets up through this plugin's own access.
      const endpoint = defineEndpoint({
        name: SUBMIT_ENDPOINT,
        verify: hmacSignature({ secret: secretName, header: SIGNATURE_HEADER, algorithm: "sha256" }),
        // Room for 3 MB of attached files once they are base64 encoded. Everything else a form sends is tiny.
        maxBodyBytes: 5 * 1024 * 1024,
        // The same attempt sent twice (a double click, a retry after a dropped connection) is stored once.
        idempotencyKey: ({ body }) => {
          const submission = readSubmission(body);
          return submission ? `${submission.form}:${submission.key}` : undefined;
        },
        handler: async ({ body, server, logger }) =>
          respond(
            await processSubmission(
              { server, logger, options, salt: await visitorSalt(ctx.resolveSecret, secretName), captchaSecret: captcha ? () => ctx.resolveSecret(captcha.secret) : undefined },
              body,
            ),
          ),
      });

      return ctx.compose(
        config,
        ctx.addCollection({
          slug: FORMS,
          labels: { singular: "Form", plural: "Forms" },
          // The website has to draw a form, so anyone can read one. Nothing private is stored on it.
          access: { read: "true", create: staff, update: staff, delete: staff },
          admin: { hidden: true, useAsTitle: "name", defaultColumns: ["name", "slug", "enabled", "updatedAt"], group: "Forms" },
          ...(codeForms.length > 0 ? { initialDataKey: "slug", initialData: codeForms } : {}),
          hooks: {
            beforeChange: [
              ({ data, doc }) => {
                const merged = { ...doc, ...data } as Record<string, any>;
                const slug = (merged.slug as string | undefined)?.trim() || slugFrom(String(merged.name ?? ""));
                if (!slug || !SLUG_PATTERN.test(slug)) {
                  throw new ValidationError(SLUG_PROBLEM);
                }
                const problems = formProblems(merged.fields);
                if (problems.length > 0) throw new ValidationError(problems.join(" "));
                if (merged.redirectUrl && !isSafeRedirect(String(merged.redirectUrl))) {
                  throw new ValidationError(REDIRECT_PROBLEM);
                }
                return { ...data, slug };
              },
            ],
            afterRead: [
              ({ doc }) =>
                captcha && doc.captcha ? { ...doc, captchaWidget: { provider: captcha.provider, siteKey: captcha.siteKey } } : doc,
            ],
          },
          fields: [
            { name: "name", type: "text", label: "Name", required: true, admin: { description: "Only your team sees this, for example \"Contact us\"." } },
            { name: "slug", type: "text", label: "Slug", unique: true, admin: { description: "The form's id on your site: `<FormBlock form=\"contact-us\" />`. Made from the name if you leave it empty." } },
            { name: "description", type: "textarea", label: "Intro text", admin: { description: "Shown above the fields." } },
            {
              name: "fields",
              type: "array",
              label: "Fields",
              required: true,
              minRows: 1,
              maxRows: 60,
              admin: { description: "Drag to reorder. Visitors see the fields in this order." },
              fields: [
                { name: "label", type: "text", label: "Question", required: true },
                { name: "name", type: "text", label: "Key", required: true, admin: { description: "How the answer is stored and named in an export, for example `fullName`." } },
                { name: "type", type: "select", label: "Type", required: true, defaultValue: "text", options: FIELD_TYPES.map((type) => ({ value: type, label: TYPE_LABELS[type] })) },
                { name: "required", type: "boolean", label: "Required", defaultValue: false, admin: { condition: "siblingData.type != 'hidden'" } },
                { name: "placeholder", type: "text", label: "Placeholder", admin: { condition: "siblingData.type == 'text' || siblingData.type == 'email' || siblingData.type == 'phone' || siblingData.type == 'select'" } },
                { name: "helpText", type: "text", label: "Help text", admin: { condition: "siblingData.type != 'hidden'" } },
                { name: "multiline", type: "boolean", label: "Long answer", admin: { condition: "siblingData.type == 'text'" } },
                { name: "maxLength", type: "number", label: "Most characters", admin: { condition: "siblingData.type == 'text'" } },
                {
                  name: "options",
                  type: "array",
                  label: "Choices",
                  admin: { condition: "siblingData.type == 'select'" },
                  fields: [
                    { name: "label", type: "text", label: "Label", required: true },
                    { name: "value", type: "text", label: "Value", required: true },
                  ],
                },
                { name: "defaultValue", type: "text", label: "Fixed value", admin: { condition: "siblingData.type == 'hidden'", description: "Stored with every submission, unless the page sets another." } },
                { name: "accept", type: "text", label: "Accepted files", admin: { condition: "siblingData.type == 'file'", description: "MIME types separated by commas, such as application/pdf, image/*. Leave empty to accept any." } },
                { name: "maxFileSizeMb", type: "number", label: "Largest file (MB)", admin: { condition: "siblingData.type == 'file'" } },
                { name: "multiple", type: "boolean", label: "Allow several files", admin: { condition: "siblingData.type == 'file'" } },
              ],
            },
            { name: "submitLabel", type: "text", label: "Button text", defaultValue: "Send" },
            { name: "successMessage", type: "textarea", label: "Thank-you message", defaultValue: "Thank you. We received your answers." },
            { name: "redirectUrl", type: "text", label: "Send visitors to", admin: { description: "Optional. A page to open after a successful submit, instead of the thank-you message." } },
            ...(captcha ? [{ name: "captcha", type: "boolean" as const, label: `Ask visitors to pass ${captcha.provider}`, defaultValue: true }] : []),
            { name: "captchaWidget", type: "json", label: "Captcha widget", admin: { hidden: true, readOnly: true } },
            { name: "enabled", type: "boolean", label: "Accepting answers", defaultValue: true },
          ],
        }),
        ctx.addCollection({
          slug: SUBMISSIONS,
          labels: { singular: "Submission", plural: "Submissions" },
          // Only the submit endpoint creates submissions. Nobody, signed in or not, can write one over the API.
          access: { read: `(${staff}) || (${submitter})`, create: submitter, update: staff, delete: staff },
          admin: { hidden: true, useAsTitle: "formName", defaultColumns: ["formName", "status", "createdAt"] },
          fields: [
            { name: "form", type: "relationship", relationTo: FORMS, label: "Form", required: true, admin: { readOnly: true } },
            { name: "formName", type: "text", label: "Form name", admin: { readOnly: true, description: "Kept so a submission is still readable after its form is deleted." } },
            { name: "data", type: "json", label: "Answers", admin: { readOnly: true } },
            { name: "status", type: "select", label: "Status", defaultValue: "new", options: ["new", "read", "spam"] },
            { name: "visitor", type: "text", label: "Visitor", admin: { hidden: true, readOnly: true, description: "A one-way hash of the visitor's address, used only to limit repeat submissions." } },
            {
              name: "capabilities",
              type: "json",
              label: "Capabilities",
              defaultValue: { captcha: captcha ? { provider: captcha.provider } : undefined, uploads: options.uploads ?? "media" },
              admin: { hidden: true, readOnly: true },
            },
          ],
        }),
        ctx.addBlock(
          formBlock,
          options.blocks === false
            ? undefined
            : { attachTo: Array.isArray(options.blocks) ? options.blocks : ["*"] },
        ),
        ctx.addEndpoint(endpoint),
        ctx.addPage({
          slug: "form-builder-center",
          label: "Forms",
          icon: "ClipboardList",
          layout: "full",
          component: "form-builder.center",
          access: staff,
        }),
      );
    },
  };
});

const TYPE_LABELS = { text: "Text", email: "Email", phone: "Phone", date: "Date", select: "Dropdown", checkbox: "Checkbox", file: "File upload", hidden: "Hidden" } as const;

/** Turns a result into the endpoint's answer: success is `200`, and each kind of refusal has its own status. */
function respond(result: SubmissionResult) {
  return result.ok ? result : { status: STATUS[result.code], body: result };
}
