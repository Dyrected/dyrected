import type { CollectionConfig } from "../types/schema-config.js";
import type { Block, Field } from "../types/index.js";
import type { AIConfig, AIPIIConfig } from "../types/ai.js";

export const NON_NEGOTIABLE_CREDENTIAL_FIELDS = new Set([
  "password",
  "salt",
  "hash",
  "resetPasswordToken",
  "apiKey",
  "token",
  "secret",
  "accessToken",
  "refreshToken",
  "privateKey",
  "private_key",
  "webhookSecret",
  "webhook_secret",
  "authSecret",
  "auth_secret",
  "cvv",
  "cvc",
  "pin",
]);

/**
 * Masks an email address to protect privacy (e.g. "john.doe@example.com" -> "j***@example.com").
 */
export function maskEmail(email: string, strategy: "mask" | "token" = "mask"): string {
  if (!email || typeof email !== "string") return email;
  if (strategy === "token") return "[REDACTED_EMAIL]";

  const atIdx = email.indexOf("@");
  if (atIdx <= 1) {
    return "***@" + (email.slice(atIdx + 1) || "example.com");
  }
  const prefix = email[0];
  const domain = email.slice(atIdx);
  return `${prefix}***${domain}`;
}

/**
 * Masks a phone number (e.g. "+1 555-234-5678" -> "+1 ***-***-5678").
 */
export function maskPhone(phone: string, strategy: "mask" | "token" = "mask"): string {
  if (!phone || typeof phone !== "string") return phone;
  if (strategy === "token") return "[REDACTED_PHONE]";

  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "***-***-****";
  const lastFour = digits.slice(-4);
  return `***-***-${lastFour}`;
}

/**
 * High-performance regex patterns for common PII.
 */
export const PII_REGEX_PATTERNS: Record<string, RegExp> = {
  email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  phone_number: /(?:\+?\d{1,3}[-\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-\s]?\d{4}\b/g,
  phoneNumber: /(?:\+?\d{1,3}[-\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-\s]?\d{4}\b/g,
  phone: /(?:\+?\d{1,3}[-\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-\s]?\d{4}\b/g,
  credit_card: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g,
  ssn: /\b\d{3}-\d{2}-\d{4}\b/g,
  ipv4: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
  ipv6: /(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,7}:|(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}/g,
  iban: /\b[A-Z]{2}\d{2}[A-Z0-9]{4}\d{7}([A-Z0-9]?){0,16}\b/g,
  api_key: /\b(?:sk_(?:live|test)_[0-9a-zA-Z_]{16,}|ghp_[0-9a-zA-Z_]{20,}|AKIA[0-9A-Z]{16})\b/g,
  jwt: /\beyJ[a-zA-Z0-9_-]+\.eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g,
  passport: /\b[A-Z]{1,2}[0-9]{6,9}\b/g,
};

const PII_PATTERN_PRIORITY: Record<string, number> = {
  api_key: 1,
  jwt: 2,
  iban: 3,
  credit_card: 4,
  ipv6: 5,
  ipv4: 6,
  email: 7,
  passport: 8,
  ssn: 9,
  phone: 10,
  phone_number: 10,
  phoneNumber: 10,
};

/**
 * Scrubs unstructured free text using configured regex patterns and custom scrubbers.
 */
export function maskTextPII(text: string, piiConfig?: AIPIIConfig): string {
  if (!text || typeof text !== "string") return text;
  if (!piiConfig || piiConfig.enabled === false) return text;

  let result = text;
  const strategy = piiConfig.strategy || "mask";
  const rawPatterns = piiConfig.patterns || [
    "email",
    "phone",
    "phone_number",
    "phoneNumber",
    "ssn",
    "credit_card",
    "ipv4",
  ];

  // Execute in order of specificity so structured tokens/IPs/cards are scrubbed before phone/ssn
  const patterns = [...rawPatterns].sort(
    (a, b) => (PII_PATTERN_PRIORITY[a] ?? 99) - (PII_PATTERN_PRIORITY[b] ?? 99)
  );

  for (const patternName of patterns) {
    const regex = PII_REGEX_PATTERNS[patternName];
    if (!regex) continue;

    result = result.replace(regex, (match) => {
      switch (patternName) {
        case "email":
          return maskEmail(match, strategy);
        case "phone":
        case "phone_number":
        case "phoneNumber":
          return maskPhone(match, strategy);
        case "credit_card":
          return strategy === "token"
            ? "[REDACTED_CREDIT_CARD]"
            : "****-****-****-" + match.replace(/\D/g, "").slice(-4);
        case "ssn":
          return strategy === "token" ? "[REDACTED_SSN]" : "***-**-" + match.replace(/\D/g, "").slice(-4);
        case "ipv4":
          return "[REDACTED_IP]";
        case "ipv6":
          return "[REDACTED_IPV6]";
        case "iban":
          return strategy === "token"
            ? "[REDACTED_IBAN]"
            : "****-****-" + match.replace(/\s/g, "").slice(-4);
        case "api_key":
          return "[REDACTED_API_KEY]";
        case "jwt":
          return "[REDACTED_JWT]";
        case "passport":
          return strategy === "token" ? "[REDACTED_PASSPORT]" : "***" + match.slice(-3);
        default:
          return "[REDACTED]";
      }
    });
  }

  if (typeof piiConfig.customScrubber === "function") {
    result = piiConfig.customScrubber(result);
  }

  return result;
}

export interface SanitizeDocForAIOptions {
  doc: Record<string, unknown>;
  collectionConfig?: CollectionConfig;
  globalAIConfig?: AIConfig;
}

/** Field types whose text can hold an email or phone number. */
const TEXT_TYPES = new Set(["text", "textarea", "email", "phone"]);
/** Keys the free-text scrubber leaves alone: they identify rows, not people. */
const STRUCTURAL_KEYS = new Set(["id", "blockType"]);

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(value));

/** The fields stored side by side at one level. A `row` only arranges its children. */
const storedFields = (fields: Field[] = []): Field[] =>
  fields.flatMap((field) => (field.type === "row" ? storedFields(field.fields) : [field]));

/** Whether a field is an email or phone number, by its type or, failing that, its name. */
function contactKind(name: string, field: Field | undefined): { kind: "email" | "phone"; typed: boolean } | null {
  const type = field?.type as string | undefined;
  if (type === "email") return { kind: "email", typed: true };
  if (type === "phone") return { kind: "phone", typed: true };
  if (type !== undefined && !TEXT_TYPES.has(type)) return null;
  const normalized = name.toLowerCase().replace(/[_\s-]/g, "");
  if (normalized.includes("email")) return { kind: "email", typed: false };
  if (normalized.includes("phone") || ["tel", "telephone", "mobile", "cell"].includes(normalized)) {
    return { kind: "phone", typed: false };
  }
  return null;
}

const isRedacted = (field: Field) => field.ai?.redact === true || field.ai?.redact === "mask";

const masksContacts = (ai: AIConfig | undefined, field: Field | undefined) =>
  ai?.pii?.enabled !== false && field?.ai?.allowRaw !== true;

/** A name alone is not enough: `emailSubject` holding "Welcome" is page copy, not an address. */
function maskContact(value: string, contact: { kind: "email" | "phone"; typed: boolean }, ai: AIConfig | undefined) {
  const looksRight = contact.kind === "email" ? value.includes("@") : (value.match(/\d/g)?.length ?? 0) >= 7;
  if (!contact.typed && !looksRight) return value;
  return contact.kind === "email" ? maskEmail(value, ai?.pii?.strategy) : maskPhone(value, ai?.pii?.strategy);
}

/** Applies credential stripping and field privacy settings to one level of a document, then to everything inside it. */
function sanitizeLevel(fields: Field[], data: Record<string, unknown>, ai: AIConfig | undefined): Record<string, unknown> {
  const byName = new Map(storedFields(fields).map((field) => [field.name, field]));
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(data)) {
    const field = byName.get(key);
    if (NON_NEGOTIABLE_CREDENTIAL_FIELDS.has(key) || field?.ai?.exclude === true) continue;

    // An explicit `redact` wins over the lighter masking an email or phone field gets on its own.
    if (field && isRedacted(field)) {
      result[key] = value === null || value === undefined ? value : "[REDACTED]";
      continue;
    }

    const contact = contactKind(key, field);
    const isText = typeof value === "string" || (Array.isArray(value) && value.every((item) => typeof item === "string"));
    if (contact && isText) {
      const mask = (item: string) => (masksContacts(ai, field) ? maskContact(item, contact, ai) : item);
      result[key] = Array.isArray(value) ? value.map((item) => mask(item as string)) : mask(value as string);
    } else if (contact?.typed && typeof value === "number") {
      result[key] = masksContacts(ai, field) ? maskContact(String(value), contact, ai) : value;
    } else {
      result[key] = sanitizeValue(field, value, ai);
    }
  }
  return result;
}

/** Walks into groups, lists and blocks. Values with no field definition, such as JSON, are matched by key name. */
function sanitizeValue(field: Field | undefined, value: unknown, ai: AIConfig | undefined): unknown {
  if (Array.isArray(value)) return value.map((item) => sanitizeValue(field, item, ai));
  if (!isPlainObject(value)) return value;
  const fields =
    field?.type === "blocks" ? field.blocks?.find((block: Block) => block.slug === value.blockType)?.fields : field?.fields;
  return sanitizeLevel(fields ?? [], value, ai);
}

/** Keys Dyrected fills in itself, none of which hold what a person typed. */
const SYSTEM_KEYS = new Set([...STRUCTURAL_KEYS, "createdAt", "updatedAt", "createdBy", "updatedBy"]);
const LINK = /^(https?:\/\/|\/)/;

/**
 * Masks personal data typed into free text, at every depth. IDs and file addresses are left alone, because a long run
 * of digits in one looks like a phone number and masking it breaks the reference.
 */
function scrubLevel(
  fields: Field[],
  data: Record<string, unknown>,
  config: AIPIIConfig,
  upload = false,
): Record<string, unknown> {
  const byName = new Map(storedFields(fields).map((field) => [field.name, field]));
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => {
      const field = byName.get(key);
      const type = field?.type as string | undefined;
      const leave =
        (!field && SYSTEM_KEYS.has(key)) ||
        type === "relationship" ||
        type === "join" ||
        (upload && !field && ["url", "filename", "thumbnailUrl"].includes(key)) ||
        ((type === "url" || type === "image") && typeof value === "string" && LINK.test(value));
      return [key, leave ? value : scrubValue(field, value, config)];
    }),
  );
}

function scrubValue(field: Field | undefined, value: unknown, config: AIPIIConfig): unknown {
  if (typeof value === "string") return maskTextPII(value, config);
  if (Array.isArray(value)) return value.map((item) => scrubValue(field, item, config));
  if (!isPlainObject(value)) return value;
  const fields =
    field?.type === "blocks" ? field.blocks?.find((block: Block) => block.slug === value.blockType)?.fields : field?.fields;
  return scrubLevel(fields ?? [], value, config);
}

/**
 * Deterministically sanitizes a CMS document before sending it to an AI assistant, MCP client or RAG pipeline.
 * The field rules apply at every depth: inside `object`, `array` and `blocks` fields too.
 * 1. Non-negotiably strips passwords, secrets, hashes, and session tokens.
 * 2. Strips collection-level `excludeFields`.
 * 3. Applies field-level definitions:
 *    - Automatically masks `email` and `phone` by default (opt-out privacy) unless `ai: { allowRaw: true }`.
 *    - Strips fields configured with `ai: { exclude: true }`.
 *    - Masks fields configured with `ai: { redact: true }`.
 * 4. Applies collection-level `redactFields`.
 * 5. Calls custom programmatic `collectionConfig.ai.sanitizeDoc` hook if provided.
 * 6. Scrubs unstructured text if `config.ai.pii.enabled === true`.
 */
export function sanitizeDocForAI(options: SanitizeDocForAIOptions): Record<string, unknown> {
  const { doc, collectionConfig, globalAIConfig } = options;
  if (!doc || typeof doc !== "object") return doc;

  const copy: Record<string, unknown> = { ...doc };

  // 2. Collection-level excludeFields
  for (const field of collectionConfig?.ai?.excludeFields ?? []) delete copy[field];

  // 1 and 3. Credentials and field-level definitions, at every depth
  const clean = sanitizeLevel(collectionConfig?.fields ?? [], copy, globalAIConfig);

  // 4. Collection-level redactFields
  for (const field of collectionConfig?.ai?.redactFields ?? []) {
    const val = clean[field];
    if (typeof val !== "string") continue;
    if (field.toLowerCase().includes("email")) clean[field] = maskEmail(val, globalAIConfig?.pii?.strategy);
    else if (field.toLowerCase().includes("phone")) clean[field] = maskPhone(val, globalAIConfig?.pii?.strategy);
    else clean[field] = "[REDACTED]";
  }

  // 5. Collection-level custom sanitizeDoc hook
  const result =
    typeof collectionConfig?.ai?.sanitizeDoc === "function" ? collectionConfig.ai.sanitizeDoc(clean) : clean;

  // 6. Global PII scrubber for unstructured text (if enabled)
  return globalAIConfig?.pii?.enabled === true
    ? scrubLevel(collectionConfig?.fields ?? [], result, globalAIConfig.pii, !!collectionConfig?.upload)
    : result;
}

/**
 * Why a model is not shown a value as stored:
 * - `contact`: an email or phone number, masked unless the field says `allowRaw`.
 * - `exclude` / `redact`: the field's own `ai` setting.
 * - `excludeFields` / `redactFields`: the collection's `ai` setting.
 * - `credential`: a name that always means a password or secret.
 * - `contains`: a group, list or blocks field with a protected field inside.
 */
export type AIProtection = "contact" | "exclude" | "redact" | "excludeFields" | "redactFields" | "credential" | "contains";

function hiddenBy(name: string, field: Field | undefined, ai: AIConfig | undefined): AIProtection | null {
  if (NON_NEGOTIABLE_CREDENTIAL_FIELDS.has(name)) return "credential";
  if (field?.ai?.exclude === true) return "exclude";
  if (field && isRedacted(field)) return "redact";
  return contactKind(name, field) && masksContacts(ai, field) ? "contact" : null;
}

const childFields = (field: Field | undefined): Field[] =>
  field?.type === "blocks" ? (field.blocks ?? []).flatMap((block: Block) => block.fields) : (field?.fields ?? []);

const holdsHidden = (fields: Field[], ai: AIConfig | undefined): boolean =>
  storedFields(fields).some((field) => hiddenBy(field.name ?? "", field, ai) || holdsHidden(childFields(field), ai));

/**
 * Whether a model is kept from seeing any part of what a dotted path ends on, and why. Filtering, sorting or grouping
 * by such a path would give the value away one guess at a time.
 */
export function aiProtectedPath(
  path: string,
  collectionConfig: CollectionConfig,
  globalAIConfig?: AIConfig,
): AIProtection | null {
  const segments = path.split(".");
  const top = segments[0]!;
  if (collectionConfig.ai?.excludeFields?.includes(top)) return "excludeFields";
  if (collectionConfig.ai?.redactFields?.includes(top)) return "redactFields";

  let fields = collectionConfig.fields ?? [];
  let field: Field | undefined;
  for (const segment of segments) {
    if (/^\d+$/.test(segment)) continue;
    field = storedFields(fields).find((candidate) => candidate.name === segment);
    const hidden = hiddenBy(segment, field, globalAIConfig);
    if (hidden) return hidden;
    fields = childFields(field);
  }
  return holdsHidden(fields, globalAIConfig) ? "contains" : null;
}
