import { FIELD_TYPES, LIMITS, MAX_TOTAL_FILE_BYTES, type FileUpload, type FormField, type PublicForm } from "./types.js";

const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*$/;
/** Names that would collide with what a submission already stores. */
const RESERVED_NAMES = new Set(["id", "form", "status", "createdAt", "updatedAt", "website", "key"]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const MAX_FILES = 5;
export const DEFAULT_MAX_FILE_MB = 3;

/** The problems with a form's field list, in words an editor can act on. Empty when the form can be saved. */
export function formProblems(fields: readonly Partial<FormField>[] | undefined): string[] {
  const problems: string[] = [];
  if (!fields || fields.length === 0) return ["Add at least one field."];
  if (fields.length > LIMITS.fields) problems.push(`A form can have at most ${LIMITS.fields} fields.`);
  const seen = new Set<string>();
  fields.forEach((field, index) => {
    const where = field.label?.trim() ? `"${field.label.trim()}"` : `Field ${index + 1}`;
    const name = field.name?.trim() ?? "";
    if (!name) problems.push(`${where} needs a name.`);
    else if (!NAME_PATTERN.test(name) || name.length > LIMITS.name) {
      problems.push(`${where}: the name "${name}" must start with a letter and use only letters, numbers and underscores (${LIMITS.name} at most).`);
    } else if (RESERVED_NAMES.has(name)) problems.push(`${where}: "${name}" is reserved. Pick another name.`);
    else if (seen.has(name)) problems.push(`${where}: another field is already called "${name}".`);
    seen.add(name);
    if (!field.label?.trim()) problems.push(`${where} needs a label.`);
    if (!field.type || !(FIELD_TYPES as readonly string[]).includes(field.type)) problems.push(`${where} needs a type.`);
    if (field.type === "select") {
      const options = field.options ?? [];
      if (options.length === 0) problems.push(`${where} is a dropdown, so it needs at least one choice.`);
      if (options.length > LIMITS.options) problems.push(`${where} can have at most ${LIMITS.options} choices.`);
      const values = options.map((option) => option.value);
      if (values.some((value) => !value?.trim())) problems.push(`${where} has a choice with no value.`);
      if (new Set(values).size !== values.length) problems.push(`${where} has two choices with the same value.`);
    }
    if (field.type === "file" && field.maxFileSizeMb !== undefined && !(field.maxFileSizeMb > 0 && field.maxFileSizeMb <= 100)) {
      problems.push(`${where}: the largest file must be between 0 and 100 MB.`);
    }
  });
  return problems;
}

/** The decoded size of a base64 string, without decoding it. */
export function base64Bytes(data: string): number {
  const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
  return Math.floor((data.length * 3) / 4) - padding;
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

function isFileUpload(value: unknown): value is FileUpload {
  if (!value || typeof value !== "object") return false;
  const file = value as Record<string, unknown>;
  return typeof file.name === "string" && file.name.length > 0 && file.name.length <= 200 && typeof file.type === "string" && file.type.length <= 100 && typeof file.data === "string" && file.data.length > 0;
}

/** Why a file answer cannot be accepted, or `undefined` when it can. */
function fileProblem(field: FormField, raw: unknown): string | undefined {
  const files = Array.isArray(raw) ? raw : [raw];
  const label = field.label;
  if (!files.every(isFileUpload)) return `${label} has a file that was not attached properly.`;
  if (!field.multiple && files.length > 1) return `${label} takes one file.`;
  if (files.length > MAX_FILES) return `${label} takes at most ${MAX_FILES} files.`;
  const accepted = acceptedTypes(field);
  const limit = Math.min(field.maxFileSizeMb ?? DEFAULT_MAX_FILE_MB, MAX_TOTAL_FILE_BYTES / 1024 / 1024) * 1024 * 1024;
  for (const file of files as FileUpload[]) {
    if (!BASE64.test(file.data)) return `${file.name} could not be read.`;
    if (base64Bytes(file.data) > limit) return `${file.name} is larger than ${Math.round((limit / 1024 / 1024) * 10) / 10} MB.`;
    if (!typeAccepted(accepted, file.type)) return `${file.name} is not a type of file this form accepts.`;
  }
  return undefined;
}

/** The total decoded byte size of a list of uploaded files. */
export function totalFileBytes(files: readonly FileUpload[]): number {
  return files.reduce((sum, file) => sum + base64Bytes(file.data), 0);
}

/** The form as the website needs it, without anything only the team should see. Safe to call on an already-normalized form. */
export function toPublicForm(form: Record<string, any>): PublicForm {
  const captcha =
    form.captcha && typeof form.captcha === "object"
      ? (form.captcha as PublicForm["captcha"])
      : form.captcha && form.captchaWidget
        ? (form.captchaWidget as PublicForm["captcha"])
        : undefined;
  return {
    slug: form.slug,
    name: form.name,
    description: form.description || undefined,
    fields: (form.fields ?? []) as FormField[],
    submitLabel: form.submitLabel || "Send",
    successMessage: form.successMessage || "Thank you. We received your answers.",
    redirectUrl: form.redirectUrl || undefined,
    captcha,
  };
}

/** Builds starting form values from each field's default and any overrides passed by the page. */
export function defaultValuesFor(fields: readonly FormField[], initial?: Record<string, unknown>): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const field of fields) {
    const override = initial?.[field.name];
    if (override !== undefined) {
      values[field.name] = override;
      continue;
    }
    if (field.type === "checkbox") {
      values[field.name] = field.defaultValue === true || field.defaultValue === "true";
    } else if (field.type === "file") {
      values[field.name] = [];
    } else if (field.defaultValue !== undefined) {
      values[field.name] = String(field.defaultValue);
    } else {
      values[field.name] = "";
    }
  }
  return values;
}

export interface ValidationOutcome {
  /** The cleaned answers, by field name. Only fields the form defines are kept. */
  values: Record<string, unknown>;
  /** The first problem for each field that has one, written for the visitor. */
  errors: Record<string, string>;
}

const isBlank = (value: unknown) => value === undefined || value === null || (typeof value === "string" && value.trim() === "") || (Array.isArray(value) && value.length === 0);

/** True for a real calendar date written `YYYY-MM-DD`, so `2025-02-30` is refused. */
function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * Checks a visitor's answers against a form and returns them cleaned.
 *
 * The server runs this on every submission and the website runs the same function before sending, so what the
 * visitor is told and what is enforced cannot disagree. Answers for fields the form does not have are dropped.
 * A `file` answer is a list of {@link FileUpload}. They are checked here for size and type and moved into the media
 * library by the server afterwards.
 */
export function validateSubmission(fields: readonly FormField[], input: Record<string, unknown>): ValidationOutcome {
  const values: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  let attachedBytes = 0;

  for (const field of fields) {
    const raw = input[field.name];
    const label = field.label;
    const fail = (message: string) => {
      errors[field.name] = message;
    };

    if (field.type === "checkbox") {
      const ticked = raw === true || raw === "true" || raw === "on";
      if (field.required && !ticked) fail(`${label} must be ticked.`);
      values[field.name] = ticked;
      continue;
    }

    if (isBlank(raw)) {
      if (field.type === "hidden" && typeof field.defaultValue === "string") values[field.name] = field.defaultValue;
      else if (field.required && field.type !== "hidden") fail(`${label} is required.`);
      continue;
    }

    if (field.type === "file") {
      const problem = fileProblem(field, raw);
      if (problem) {
        fail(problem);
        continue;
      }
      const files = Array.isArray(raw) ? (raw as FileUpload[]) : [raw as FileUpload];
      attachedBytes += totalFileBytes(files);
      if (attachedBytes > MAX_TOTAL_FILE_BYTES) {
        fail(`All attached files together must be ${Math.round((MAX_TOTAL_FILE_BYTES / 1024 / 1024) * 10) / 10} MB or smaller.`);
      } else {
        values[field.name] = files;
      }
      continue;
    }

    if (typeof raw !== "string") {
      fail(`${label} is not valid.`);
      continue;
    }
    const text = raw.trim();

    switch (field.type) {
      case "text": {
        const limit = field.maxLength ?? (field.multiline ? LIMITS.multiline : LIMITS.text);
        if (text.length > limit) fail(`${label} must be ${limit} characters or fewer.`);
        else values[field.name] = text;
        break;
      }
      case "email": {
        if (text.length > LIMITS.email || !EMAIL_PATTERN.test(text)) fail(`Enter a valid email address for ${label}.`);
        else values[field.name] = text.toLowerCase();
        break;
      }
      case "phone": {
        const digits = text.replace(/\D/g, "");
        // Digits with the usual separators, an optional leading +, and a length every country's numbers fit in.
        if (!/^\+?[\d\s().-]+$/.test(text) || digits.length < 7 || digits.length > 15) fail(`Enter a valid phone number for ${label}.`);
        else values[field.name] = text;
        break;
      }
      case "date": {
        if (!isCalendarDate(text)) fail(`Enter ${label} as a date, like 2025-06-30.`);
        else values[field.name] = text;
        break;
      }
      case "select": {
        if (!(field.options ?? []).some((option) => option.value === text)) fail(`Choose one of the options for ${label}.`);
        else values[field.name] = text;
        break;
      }
      case "hidden": {
        if (text.length > LIMITS.hidden) fail(`${label} is too long.`);
        else values[field.name] = text;
        break;
      }
    }
  }
  return { values, errors };
}

/**
 * Writes rows as CSV a spreadsheet opens safely. A cell that starts with `=`, `@`, a tab, or a `+` or `-` followed by
 * anything but digits would be run as a formula by Excel and Google Sheets, so a visitor could plant one in a form
 * answer; those cells get a leading apostrophe, the way OWASP advises.
 */
export function toCsv(columns: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const cell = (value: unknown): string => {
    let text = value === null || value === undefined ? "" : Array.isArray(value) ? value.join("; ") : typeof value === "object" ? JSON.stringify(value) : String(value);
    // A leading + or - is fine on a phone number or a negative amount, so only prefix it when something else follows.
    if (/^[=@\t\r]/.test(text) || (/^[+-]/.test(text) && !/^[+-][\d\s().,-]*$/.test(text))) text = `'${text}`;
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [columns, ...rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** The accepted file types of a `file` field as a list, from the comma-separated text it is stored as. */
export function acceptedTypes(field: Pick<FormField, "accept">): string[] {
  return (field.accept ?? "").split(",").map((type) => type.trim().toLowerCase()).filter(Boolean);
}

/** Types a browser runs when it opens them. A visitor's upload is never one of these unless the form names it. */
const ACTIVE_TYPES = new Set(["text/html", "application/xhtml+xml", "image/svg+xml", "text/javascript", "application/javascript", "application/x-javascript"]);

/**
 * True when a file's MIME type is allowed by a list that may hold groups such as `image/*`. An empty list allows any
 * type, except the ones a browser would run (HTML, SVG, scripts): a stranger's file is stored next to your own, so those
 * are only accepted when the form's list names them.
 */
export function typeAccepted(accepted: readonly string[], mime: string): boolean {
  const type = mime.toLowerCase();
  if (ACTIVE_TYPES.has(type)) return accepted.includes(type);
  if (accepted.length === 0) return true;
  return accepted.some((entry) => (entry.endsWith("/*") ? type.startsWith(entry.slice(0, -1)) : entry === type));
}
