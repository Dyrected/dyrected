/** The collections, block and endpoint this plugin adds. Everything a plugin adds starts with its name, so two plugins cannot clash. */
export const FORMS = "form-builder_forms";
export const SUBMISSIONS = "form-builder_submissions";
export const FORM_BLOCK = "form-builder_form";
/** The endpoint's full name. It is served at `/api/webhooks/form-builder/submit`. */
export const SUBMIT_ENDPOINT = "form-builder/submit";
/** The header that carries the signature the website's server adds to every submission. */
export const SIGNATURE_HEADER = "x-form-builder-signature";
/** The name of the secret both sides share, unless the plugin is given another with `secretName`. */
export const DEFAULT_SECRET_NAME = "FORM_BUILDER_SECRET";

/** What a visitor can be asked for. */
export const FIELD_TYPES = ["text", "email", "phone", "date", "select", "checkbox", "file", "hidden"] as const;
export type FormFieldType = (typeof FIELD_TYPES)[number];

export interface FormFieldOption {
  /** What the visitor sees. */
  label: string;
  /** What is stored. */
  value: string;
}

/**
 * One question on a form. It is stored as it is written here, in the `fields` list of a form, and the website
 * receives the same shape, so a custom form renderer can be built from it.
 */
export interface FormField {
  /**
   * The key the answer is stored under, and the column name in a CSV export. Start with a letter, then letters,
   * numbers and underscores, for example `fullName`. Changing it later splits old and new answers into two columns.
   */
  name: string;
  /** The question the visitor reads. */
  label: string;
  type: FormFieldType;
  /** The visitor must answer. For a checkbox that means it must be ticked. */
  required?: boolean;
  placeholder?: string;
  /** A line of guidance shown under the field. */
  helpText?: string;
  /** For `select`: the choices. */
  options?: FormFieldOption[];
  /** For `text`: show a larger box for longer answers. */
  multiline?: boolean;
  /** For `text`: the most characters accepted. Default 2000 for a larger box, otherwise 200. */
  maxLength?: number;
  /** For `hidden`: the value stored when the page does not pass one. For `select` and `checkbox`: the starting choice. */
  defaultValue?: string | boolean;
  /** For `file`: the file types accepted, separated by commas: MIME types such as `application/pdf` or groups such as `image/*`. Empty accepts any. */
  accept?: string;
  /** For `file`: the largest file, in megabytes. Default 3. A whole submission may carry 3 MB of files at most. */
  maxFileSizeMb?: number;
  /** For `file`: allow more than one file. */
  multiple?: boolean;
}

/**
 * A file a visitor attached. It travels inside the signed submission as base64, because the endpoint takes JSON, and is
 * moved into the media library once the submission has passed every check.
 */
export interface FileUpload {
  /** The file's name as the visitor's device has it. */
  name: string;
  /** Its MIME type, such as `application/pdf`. */
  type: string;
  /** The file's bytes, base64 encoded. */
  data: string;
}

/** The most all files of one submission may weigh, in bytes of the original files. Base64 and JSON overhead must fit the endpoint's 5 MB body limit. */
export const MAX_TOTAL_FILE_BYTES = 3 * 1024 * 1024;

/** A form as the website receives it. Only what is needed to draw it and check the answers. */
export interface PublicForm {
  slug: string;
  name: string;
  description?: string;
  fields: FormField[];
  submitLabel: string;
  successMessage: string;
  /** Where to send the visitor after a successful submit. When set, it replaces the success message. */
  redirectUrl?: string;
  /** The widget the page must show, when this form asks for a captcha. */
  captcha?: PublicCaptcha;
}

/** What the page needs to show a captcha widget. Never contains a secret. */
export interface PublicCaptcha {
  /** `turnstile`, `recaptcha`, `hcaptcha`, or the `provider` name you gave a custom one. */
  provider: string;
  /** The public key the widget is given. */
  siteKey?: string;
}

/** What a visitor's browser sends to the website's own route, before the server adds the signature. */
export interface SubmissionInput {
  /** The form's `slug`. */
  form: string;
  /** Answers by field name. */
  values: Record<string, unknown>;
  /** A random value made once per attempt. Retries of the same attempt carry the same one, so a form is stored once. */
  key: string;
  /** The captcha widget's answer. */
  captchaToken?: string;
  /** The hidden decoy field. A person leaves it empty. */
  website?: string;
}

/** What the website's server sends to the endpoint. The signature covers all of it. */
export interface SignedSubmission extends SubmissionInput {
  /** The visitor's address as the website's server saw it, for the per-visitor limit. */
  ip?: string;
  /** Seconds since 1970, so a captured request cannot be replayed later. */
  timestamp: number;
}

export type SubmissionErrorCode = "invalid" | "captcha" | "rate-limited" | "not-found" | "closed" | "stale" | "unavailable";

/** The answer to a submission. */
export type SubmissionResult =
  | { ok: true; message: string; redirectUrl?: string }
  | { ok: false; message: string; code: SubmissionErrorCode; fields?: Record<string, string> };

/** The status a team member sets on a submission. */
export const SUBMISSION_STATUSES = ["new", "read", "spam"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

/** The most a name, label or answer may hold. Forms take input from strangers, so every length is capped. */
export const LIMITS = {
  name: 64,
  label: 200,
  option: 200,
  options: 100,
  fields: 60,
  text: 200,
  multiline: 2000,
  hidden: 500,
  email: 254,
} as const;
