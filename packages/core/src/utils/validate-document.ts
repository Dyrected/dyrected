import type { Block, Field } from "../types/index.js";
import type { FieldValidationIssue } from "../services/errors.js";
import { isFieldConditionVisible, resolveFieldBlocks, validateLeafValue } from "./validate-blocks.js";

export interface DocumentIssue {
  /** Where the problem is, such as `layout.1.heading`. */
  path: string;
  code: "REQUIRED" | "INVALID" | "UNKNOWN_FIELD" | "UNKNOWN_BLOCK" | "INVALID_OPTION" | "TOO_LONG" | "TOO_SHORT" | "ROW_COUNT";
  message: string;
}

export interface ValidateDocumentOptions {
  blocks?: ReadonlyArray<Block>;
  user?: unknown;
  /** Check only the top-level fields present in `data`, as for a patch. Anything nested is checked in full. */
  partial?: boolean;
  /** The record as it would be after the write, for `admin.condition`. */
  doc?: Record<string, unknown>;
}

/** Stored on every record or added by the system, so sending them back is not an error. */
const SYSTEM_KEYS = new Set(["id", "createdAt", "updatedAt", "createdBy", "updatedBy", "__workflow", "_workflow"]);
const BLOCK_KEYS = new Set(["id", "blockType", "variant", "blockName"]);
const URL_RE = /^(https?:\/\/|mailto:|tel:|\/|#)/i;
const TEXT_TYPES = new Set(["text", "textarea", "richText", "email", "url", "icon"]);

const isBlank = (value: unknown) => value === undefined || value === null || value === "";
const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

function optionValues(field: Field): unknown[] | null {
  const options = (field as { options?: unknown }).options;
  if (!Array.isArray(options)) return null;
  return options.map((option) => (isObject(option) ? option.value : option));
}

function namedFields(fields: ReadonlyArray<Field>): Field[] {
  return fields.flatMap((field) => {
    const nested = (field as { fields?: Field[] }).fields;
    return (field.type as string) === "row" && Array.isArray(nested) ? namedFields(nested) : [field];
  });
}

interface Walk {
  options: ValidateDocumentOptions;
  doc: Record<string, unknown>;
  issues: DocumentIssue[];
}

function checkLeaf(field: Field, value: unknown, path: string, walk: Walk) {
  const type = field.type as string;
  const label = (field as { label?: string }).label || (field as { name?: string }).name || path;
  const required = Boolean((field as { required?: boolean }).required);
  const add = (code: DocumentIssue["code"], message: string) => walk.issues.push({ path, code, message });

  const base: FieldValidationIssue[] = [];
  validateLeafValue(field, value, path, base);
  if (base.length > 0) {
    add(isBlank(value) || (Array.isArray(value) && value.length === 0) ? "REQUIRED" : "INVALID", base[0]!.message);
    return;
  }
  if (isBlank(value)) {
    if (required && type !== "json") add("REQUIRED", `${label} is required`);
    return;
  }

  if (TEXT_TYPES.has(type) && type !== "url" && typeof value !== "string") {
    add("INVALID", `${label} must be text${type === "richText" ? " (HTML)" : ""}`);
    return;
  }
  if (type === "url") {
    const url = isObject(value) ? value.url : value;
    if (isObject(value) && value.type === "internal") return;
    if (typeof url !== "string" || !URL_RE.test(url.trim())) {
      add("INVALID", `${label} must be a web address, a path starting with "/", "mailto:", "tel:" or "#"`);
      return;
    }
  }
  if (type === "boolean" && typeof value !== "boolean") add("INVALID", `${label} must be true or false`);
  if ((type === "date" || type === "datetime") && Number.isNaN(new Date(value as string).getTime())) {
    add("INVALID", `${label} must be a date such as 2026-01-31`);
  }

  const allowed = optionValues(field);
  const open = Boolean((field.admin as { allowNewOptions?: boolean } | undefined)?.allowNewOptions);
  if (allowed && !open && (type === "select" || type === "radio" || type === "multiSelect")) {
    const chosen = type === "multiSelect" || Array.isArray(value) ? (value as unknown[]) : [value];
    if (!Array.isArray(chosen) || chosen.some((entry) => !allowed.includes(entry))) {
      add("INVALID_OPTION", `${label} must be one of: ${allowed.join(", ")}`);
    }
  }

  // The list is open, but what goes in it is still text.
  const isText = (entry: unknown) => typeof entry === "string" && entry !== "";
  if (open && type === "select" && !isText(value)) add("INVALID", `${label} must be text`);
  if (open && type === "multiSelect" && !(Array.isArray(value) && value.every(isText))) {
    add("INVALID", `${label} must be a list of text values`);
  }

  const max = (field as { maxLength?: number }).maxLength ?? (field as { admin?: { maxLength?: number } }).admin?.maxLength;
  const min = (field as { minLength?: number }).minLength;
  if (typeof value === "string") {
    if (typeof max === "number" && value.length > max) add("TOO_LONG", `${label} allows at most ${max} characters`);
    if (typeof min === "number" && value.length < min) add("TOO_SHORT", `${label} needs at least ${min} characters`);
  }
}

function walkFields(
  fields: ReadonlyArray<Field>,
  values: Record<string, unknown>,
  basePath: string,
  walk: Walk,
  { onlyPresent = false, extra, ignore }: { onlyPresent?: boolean; extra?: Record<string, unknown>; ignore?: Set<string> } = {},
) {
  const list = namedFields(fields).filter((field) => (field.type as string) !== "join");
  const known = new Set(list.map((field) => (field as { name?: string }).name).filter(Boolean) as string[]);
  const join = (name: string) => (basePath ? `${basePath}.${name}` : name);

  for (const key of Object.keys(values)) {
    if (known.has(key) || SYSTEM_KEYS.has(key) || ignore?.has(key)) continue;
    walk.issues.push({
      path: join(key),
      code: "UNKNOWN_FIELD",
      message: `There is no field "${key}" here. Fields: ${[...known].join(", ")}.`,
    });
  }

  for (const field of list) {
    const name = (field as { name?: string }).name;
    if (!name || SYSTEM_KEYS.has(name)) continue;
    if (onlyPresent && !(name in values)) continue;
    if (!isFieldConditionVisible(field, walk.doc, values, { user: walk.options.user }, extra)) continue;

    const type = field.type as string;
    const value = values[name];
    const path = join(name);
    const required = Boolean((field as { required?: boolean }).required);
    const nested = (field as { fields?: Field[] }).fields;
    const missing = () => {
      if (required) walk.issues.push({ path, code: "REQUIRED", message: `${name} is required` });
    };

    if (type === "object" && Array.isArray(nested)) {
      if (isObject(value)) walkFields(nested, value, path, walk, { extra });
      else if (isBlank(value)) missing();
      else walk.issues.push({ path, code: "INVALID", message: `${name} must be an object` });
      continue;
    }

    if (type === "array") {
      if (!Array.isArray(value)) {
        if (isBlank(value)) missing();
        else walk.issues.push({ path, code: "INVALID", message: `${name} must be a list` });
        continue;
      }
      const { minRows, maxRows } = field as { minRows?: number; maxRows?: number };
      if (typeof minRows === "number" && value.length < minRows) {
        walk.issues.push({ path, code: "ROW_COUNT", message: `${name} needs at least ${minRows} rows` });
      }
      if (typeof maxRows === "number" && value.length > maxRows) {
        walk.issues.push({ path, code: "ROW_COUNT", message: `${name} allows at most ${maxRows} rows` });
      }
      if (Array.isArray(nested)) {
        value.forEach((row, index) => {
          if (isObject(row)) walkFields(nested, row, `${path}.${index}`, walk, { extra, ignore: new Set(["id"]) });
          else walk.issues.push({ path: `${path}.${index}`, code: "INVALID", message: "Each row must be an object" });
        });
      }
      continue;
    }

    if (type === "blocks") {
      if (!Array.isArray(value)) {
        if (isBlank(value)) missing();
        else walk.issues.push({ path, code: "INVALID", message: `${name} must be a list of blocks` });
        continue;
      }
      if (required && value.length === 0) missing();
      const bySlug = new Map(resolveFieldBlocks(field, walk.options.blocks).map((block) => [block.slug, block]));
      value.forEach((item, index) => {
        const itemPath = `${path}.${index}`;
        const slug = isObject(item) && typeof item.blockType === "string" ? item.blockType : undefined;
        const block = slug ? bySlug.get(slug) : undefined;
        if (!block) {
          walk.issues.push({
            path: `${itemPath}.blockType`,
            code: "UNKNOWN_BLOCK",
            message: `${slug ? `"${slug}" is not a block here` : "blockType is required"}. Blocks: ${[...bySlug.keys()].join(", ")}.`,
          });
          return;
        }
        const record = item as Record<string, unknown>;
        const variant = record.variant ?? block.variants?.[0]?.slug;
        walkFields(block.fields ?? [], record, itemPath, walk, {
          extra: { ...(variant !== undefined ? { variant } : {}), block: { type: block.slug, variant } },
          ignore: BLOCK_KEYS,
        });
      });
      continue;
    }

    checkLeaf(field, value, path, walk);
  }
}

/**
 * Checks a whole document, or a patch, against the schema: every field at every depth, including block types. It is
 * stricter than the REST API and is used for agent writes.
 */
export function validateDocumentData(
  fields: ReadonlyArray<Field>,
  data: Record<string, unknown>,
  options: ValidateDocumentOptions = {},
): DocumentIssue[] {
  const walk: Walk = { options, doc: options.doc ?? data, issues: [] };
  walkFields(fields, data, "", walk, { onlyPresent: options.partial });
  return walk.issues;
}
