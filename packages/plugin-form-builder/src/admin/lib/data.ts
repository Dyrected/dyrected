import { FORMS, SUBMISSIONS, type FormField } from "../../shared/types.js";

export { FORMS, SUBMISSIONS };

export type Doc = Record<string, any>;

/** A form as the builder edits it. `id` is missing until it is first saved. */
export interface FormDraft {
  id?: string;
  name: string;
  slug: string;
  description: string;
  fields: FormField[];
  submitLabel: string;
  successMessage: string;
  redirectUrl: string;
  captcha: boolean;
  enabled: boolean;
}

export const emptyForm = (): FormDraft => ({
  name: "",
  slug: "",
  description: "",
  fields: [],
  submitLabel: "Send",
  successMessage: "Thank you. We received your answers.",
  redirectUrl: "",
  captcha: true,
  enabled: true,
});

/** What the page knows about how the plugin is set up. */
export interface Setup {
  /** The captcha the app set up, or `undefined` when forms cannot ask for one. */
  captcha?: { provider: string };
  /** The upload collection files go to. */
  uploads: string;
}

/** Reads the setup the server left on the submissions schema, so the page never needs the plugin's options. */
export async function loadSetup(client: any): Promise<Setup> {
  const schemas = await client.getSchemas();
  const submissions = (schemas?.collections ?? []).find((collection: any) => collection.slug === SUBMISSIONS);
  const capabilities = (submissions?.fields?.find((field: any) => field.name === "capabilities")?.defaultValue ?? {}) as Partial<Setup>;
  return { captcha: capabilities.captcha, uploads: capabilities.uploads ?? "media" };
}

/** A stored form turned into what the builder edits. */
export function toDraft(doc: Doc): FormDraft {
  return {
    id: doc.id,
    name: doc.name ?? "",
    slug: doc.slug ?? "",
    description: doc.description ?? "",
    fields: Array.isArray(doc.fields) ? doc.fields.map(cleanField) : [],
    submitLabel: doc.submitLabel ?? "Send",
    successMessage: doc.successMessage ?? "",
    redirectUrl: doc.redirectUrl ?? "",
    captcha: doc.captcha !== false,
    enabled: doc.enabled !== false,
  };
}

/** Drops the row ids the admin adds to list items, so a field is only what the form defines. */
function cleanField(field: Doc): FormField {
  const { id: _id, ...rest } = field;
  return rest as FormField;
}

/** The body to save. Empty optional values are left out so they do not clutter the stored form. */
export function toPayload(draft: FormDraft, captchaAvailable: boolean): Doc {
  return {
    name: draft.name.trim(),
    ...(draft.slug.trim() ? { slug: draft.slug.trim() } : {}),
    description: draft.description.trim(),
    fields: draft.fields.map((field) => prune(field)),
    submitLabel: draft.submitLabel.trim() || "Send",
    successMessage: draft.successMessage.trim(),
    redirectUrl: draft.redirectUrl.trim(),
    ...(captchaAvailable ? { captcha: draft.captcha } : {}),
    enabled: draft.enabled,
  };
}

const prune = (field: FormField): FormField =>
  Object.fromEntries(Object.entries(field).filter(([, value]) => value !== undefined && value !== "" && !(Array.isArray(value) && value.length === 0))) as unknown as FormField;

/** A key for a new field from its label: `Full name` becomes `fullName`, and a clash gets a number. */
export function keyFromLabel(label: string, taken: readonly string[]): string {
  const words = label
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  let key = words.map((word, index) => (index === 0 ? word.toLowerCase() : word[0].toUpperCase() + word.slice(1).toLowerCase())).join("") || "field";
  if (/^\d/.test(key)) key = `field${key}`;
  let candidate = key.slice(0, 60);
  for (let n = 2; taken.includes(candidate); n += 1) candidate = `${key.slice(0, 56)}${n}`;
  return candidate;
}
