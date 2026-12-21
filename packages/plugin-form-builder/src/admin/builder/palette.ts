import type { FormField, FormFieldType } from "../../shared/types.js";
import { keyFromLabel, type FormDraft } from "../lib/data.js";

export interface FieldMeta {
  type: FormFieldType;
  label: string;
  shortLabel: string;
  description: string;
  defaultLabel: string;
  placeholder?: string;
}

export const FIELD_PALETTE: readonly FieldMeta[] = [
  { type: "text", label: "Text", shortLabel: "Text", description: "Short or long written answer", defaultLabel: "Full name", placeholder: "Jane Doe" },
  { type: "email", label: "Email", shortLabel: "Email", description: "Email address checked on submit", defaultLabel: "Email address", placeholder: "you@example.com" },
  { type: "phone", label: "Phone", shortLabel: "Phone", description: "International phone number", defaultLabel: "Phone number", placeholder: "+1 555 0100" },
  { type: "date", label: "Date", shortLabel: "Date", description: "Calendar date picker", defaultLabel: "Preferred date" },
  { type: "select", label: "Dropdown", shortLabel: "Dropdown", description: "Choose one option from a list", defaultLabel: "Topic" },
  { type: "checkbox", label: "Checkbox", shortLabel: "Checkbox", description: "Single yes/no or consent tick box", defaultLabel: "I agree to be contacted" },
  { type: "file", label: "File upload", shortLabel: "File", description: "Attach documents saved to Media", defaultLabel: "Attachment" },
  { type: "hidden", label: "Hidden field", shortLabel: "Hidden", description: "Fixed value sent without showing", defaultLabel: "Source" },
];

export const FIELD_META_BY_TYPE: Record<FormFieldType, FieldMeta> = Object.fromEntries(
  FIELD_PALETTE.map((meta) => [meta.type, meta]),
) as Record<FormFieldType, FieldMeta>;

/** Builds a new field with a unique key derived from its default question label. */
export function createField(type: FormFieldType, existing: readonly FormField[]): FormField {
  const meta = FIELD_META_BY_TYPE[type];
  const taken = existing.map((field) => field.name);
  const name = keyFromLabel(meta.defaultLabel, taken);
  const base: FormField = {
    name,
    label: meta.defaultLabel,
    type,
    required: type === "email",
    ...(meta.placeholder ? { placeholder: meta.placeholder } : {}),
  };
  if (type === "select") {
    return {
      ...base,
      options: [
        { label: "Option 1", value: "option-1" },
        { label: "Option 2", value: "option-2" },
      ],
    };
  }
  if (type === "file") {
    return {
      ...base,
      accept: "application/pdf, image/*",
      maxFileSizeMb: 3,
      multiple: false,
    };
  }
  if (type === "hidden") {
    return {
      name,
      label: meta.defaultLabel,
      type,
      defaultValue: "",
    };
  }
  return base;
}

export interface FormTemplate {
  id: string;
  name: string;
  description: string;
  build: () => FormDraft;
}

/** Starter forms shown when a project has no forms yet, so editors can ship something in one click. */
export const FORM_TEMPLATES: readonly FormTemplate[] = [
  {
    id: "contact",
    name: "Contact us",
    description: "Name, email, topic dropdown, and a message box.",
    build: () => ({
      name: "Contact us",
      slug: "contact-us",
      description: "Send us a message and our team will reply soon.",
      submitLabel: "Send message",
      successMessage: "Thanks for reaching out. We will get back to you shortly.",
      redirectUrl: "",
      captcha: true,
      enabled: true,
      fields: [
        { name: "fullName", label: "Full name", type: "text", required: true, placeholder: "Ada Lovelace" },
        { name: "email", label: "Email address", type: "email", required: true, placeholder: "ada@example.com" },
        {
          name: "topic",
          label: "How can we help?",
          type: "select",
          required: true,
          options: [
            { label: "General inquiry", value: "general" },
            { label: "Sales", value: "sales" },
            { label: "Support", value: "support" },
          ],
        },
        { name: "message", label: "Message", type: "text", multiline: true, required: true, placeholder: "Write your message…" },
      ],
    }),
  },
  {
    id: "newsletter",
    name: "Newsletter signup",
    description: "Short email capture with an opt-in checkbox.",
    build: () => ({
      name: "Newsletter",
      slug: "newsletter",
      description: "Get product updates once a month.",
      submitLabel: "Subscribe",
      successMessage: "You are subscribed. Watch your inbox for our next note.",
      redirectUrl: "",
      captcha: false,
      enabled: true,
      fields: [
        { name: "email", label: "Email address", type: "email", required: true, placeholder: "you@example.com" },
        { name: "consent", label: "Send me occasional product updates", type: "checkbox", required: true },
        { name: "source", label: "Signup source", type: "hidden", defaultValue: "website" },
      ],
    }),
  },
  {
    id: "job-application",
    name: "Job application",
    description: "Contact info, start date, and a PDF resume upload.",
    build: () => ({
      name: "Job application",
      slug: "job-application",
      description: "Tell us about yourself and attach your CV.",
      submitLabel: "Submit application",
      successMessage: "Application received. Our hiring team will review it soon.",
      redirectUrl: "",
      captcha: true,
      enabled: true,
      fields: [
        { name: "fullName", label: "Full name", type: "text", required: true },
        { name: "email", label: "Email address", type: "email", required: true },
        { name: "phone", label: "Phone number", type: "phone" },
        { name: "startDate", label: "Available start date", type: "date" },
        { name: "resume", label: "Resume (PDF)", type: "file", required: true, accept: "application/pdf", maxFileSizeMb: 3 },
      ],
    }),
  },
];
