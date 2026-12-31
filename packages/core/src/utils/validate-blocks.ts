import type { Block, Field } from "../types/index.js";
import { ServiceError, type FieldValidationIssue } from "../services/errors.js";
import { evaluateJexlSync } from "./jexl-helpers.js";

export interface ValidateBlockFieldsOptions {
  /** Shared block registry from `config.blocks` for resolving `blockReferences`. */
  blocks?: ReadonlyArray<Block>;
  /** Current user passed to `admin.condition` expressions and callbacks. */
  user?: unknown;
  /** Full document values passed to `admin.condition` evaluation. */
  doc?: Record<string, unknown>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fieldLabel(field: Field): string {
  const name = "name" in field && field.name ? String(field.name) : "Field";
  return ("label" in field && typeof field.label === "string" && field.label) || name.charAt(0).toUpperCase() + name.slice(1);
}

export function resolveFieldBlocks(field: Field, blockRegistry?: ReadonlyArray<Block>): Block[] {
  const record = field as { blocks?: Block[]; blockReferences?: string[] };
  const bySlug = new Map<string, Block>();
  for (const b of record.blocks ?? []) {
    if (b?.slug) bySlug.set(b.slug, b);
  }
  if (Array.isArray(record.blockReferences) && Array.isArray(blockRegistry)) {
    for (const slug of record.blockReferences) {
      if (!bySlug.has(slug)) {
        const found = blockRegistry.find((b) => b?.slug === slug);
        if (found) bySlug.set(slug, found);
      }
    }
  }
  return Array.from(bySlug.values());
}

export function isFieldConditionVisible(
  field: Field,
  doc: Record<string, unknown>,
  siblingData: Record<string, unknown>,
  options?: ValidateBlockFieldsOptions,
  extra?: Record<string, unknown>,
): boolean {
  const condition = (field as { admin?: { condition?: unknown } }).admin?.condition;
  if (!condition) return true;

  const evalContext: Record<string, unknown> = {
    ...doc,
    ...siblingData,
    siblingData,
    data: doc,
    doc,
    document: doc,
    user: options?.user,
    ...extra,
  };

  if (typeof condition === "function") {
    try {
      return Boolean((condition as (ctx: Record<string, unknown>, sibling: Record<string, unknown>) => unknown)(evalContext, siblingData));
    } catch {
      return true;
    }
  }

  if (typeof condition === "string") {
    try {
      const sanitized = condition.replace(/===/g, "==").replace(/!==/g, "!=");
      return Boolean(evaluateJexlSync(sanitized, evalContext));
    } catch {
      return true;
    }
  }

  return true;
}

function isFilledRef(val: unknown): boolean {
  if (typeof val === "string") return val.trim().length > 0;
  if (Array.isArray(val)) {
    if (val.length === 0) return false;
    return val.every(isFilledRef);
  }
  if (val && typeof val === "object") {
    const id = (val as Record<string, unknown>).id;
    return typeof id === "string" && id.trim().length > 0;
  }
  return false;
}

function isFilledUrl(val: unknown): boolean {
  if (typeof val === "string") return val.trim().length > 0;
  if (val && typeof val === "object") {
    const url = (val as Record<string, unknown>).url;
    return typeof url === "string" && url.trim().length > 0;
  }
  return false;
}

export function validateLeafValue(
  field: Field,
  value: unknown,
  path: string,
  issues: FieldValidationIssue[],
): void {
  const required = Boolean((field as { required?: boolean }).required);
  const label = fieldLabel(field);
  const type = field.type as string;

  if (type === "relationship" || type === "image") {
    if (required && !isFilledRef(value)) {
      issues.push({ field: path, message: `${label} is required` });
    }
    return;
  }

  if (type === "url") {
    if (required && !isFilledUrl(value)) {
      issues.push({ field: path, message: `${label} is required` });
    }
    return;
  }

  if (type === "multiSelect") {
    if (required && (!Array.isArray(value) || value.length === 0)) {
      issues.push({ field: path, message: `${label} requires at least one selection` });
    }
    return;
  }

  if (type === "email") {
    if (value === null || value === undefined || value === "") {
      if (required) issues.push({ field: path, message: `${label} is required` });
      return;
    }
    if (typeof value !== "string" || !EMAIL_RE.test(value)) {
      issues.push({ field: path, message: `${label} must be a valid email` });
    }
    return;
  }

  if (type === "color") {
    if (value === null || value === undefined || value === "") {
      if (required) issues.push({ field: path, message: `${label} is required` });
      return;
    }
    if (typeof value !== "string" || !/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value.trim())) {
      issues.push({ field: path, message: `${label} must be a valid hex color (for example #7C3DFF)` });
    }
    return;
  }

  if (type === "number" || type === "money") {
    if (value === null || value === undefined || value === "") {
      if (required) issues.push({ field: path, message: `${label} is required` });
      return;
    }
    const num = Number(value);
    if (Number.isNaN(num)) {
      issues.push({ field: path, message: `${label} must be a number` });
      return;
    }
    if (type === "money" && !Number.isInteger(num)) {
      issues.push({ field: path, message: `${label} must be a whole number of minor units` });
    }
    return;
  }

  if (type === "boolean") {
    if (required && typeof value !== "boolean") {
      issues.push({ field: path, message: `${label} is required` });
    }
    return;
  }

  if (
    type === "text" ||
    type === "textarea" ||
    type === "select" ||
    type === "radio" ||
    type === "richText" ||
    type === "date" ||
    type === "datetime" ||
    type === "time" ||
    type === "icon" ||
    type === "password"
  ) {
    if (required && (typeof value !== "string" || value.length === 0)) {
      issues.push({ field: path, message: `${label} is required` });
    }
  }
}

function validateInsideBlock(
  fields: ReadonlyArray<Field>,
  values: Record<string, unknown>,
  basePath: string,
  doc: Record<string, unknown>,
  options: ValidateBlockFieldsOptions | undefined,
  extra: Record<string, unknown> | undefined,
  issues: FieldValidationIssue[],
): void {
  for (const field of fields) {
    const type = field.type as string;
    if (type === "join") continue;
    if (!isFieldConditionVisible(field, doc, values, options, extra)) continue;

    if (type === "row" && "fields" in field && Array.isArray(field.fields)) {
      validateInsideBlock(field.fields as Field[], values, basePath, doc, options, extra, issues);
      continue;
    }

    if (!("name" in field) || !field.name) continue;
    const name = field.name;
    const path = basePath ? `${basePath}.${name}` : name;
    const val = values[name];

    if (type === "object" && "fields" in field && Array.isArray(field.fields)) {
      if (val && typeof val === "object" && !Array.isArray(val)) {
        validateInsideBlock(field.fields as Field[], val as Record<string, unknown>, path, doc, options, extra, issues);
      } else if ((field as { required?: boolean }).required) {
        issues.push({ field: path, message: `${fieldLabel(field)} is required` });
      }
      continue;
    }

    if (type === "array" && "fields" in field && Array.isArray(field.fields)) {
      const minRows = (field as { minRows?: number }).minRows;
      const maxRows = (field as { maxRows?: number }).maxRows;
      const label = fieldLabel(field);
      if (Array.isArray(val)) {
        if (typeof minRows === "number" && minRows > 0 && val.length < minRows) {
          issues.push({
            field: path,
            message: `${label} needs at least ${minRows} ${minRows === 1 ? "row" : "rows"}`,
          });
        }
        if (typeof maxRows === "number" && maxRows >= 0 && val.length > maxRows) {
          issues.push({
            field: path,
            message: `${label} allows at most ${maxRows} ${maxRows === 1 ? "row" : "rows"}`,
          });
        }
        val.forEach((row, index) => {
          if (row && typeof row === "object" && !Array.isArray(row)) {
            validateInsideBlock(field.fields as Field[], row as Record<string, unknown>, `${path}.${index}`, doc, options, extra, issues);
          }
        });
      } else if ((field as { required?: boolean }).required) {
        issues.push({ field: path, message: `${label} is required` });
      }
      continue;
    }

    if (type === "blocks") {
      validateBlocksArray(field, val, path, doc, options, issues);
      continue;
    }

    validateLeafValue(field, val, path, issues);
  }
}

function validateBlocksArray(
  field: Field,
  value: unknown,
  path: string,
  doc: Record<string, unknown>,
  options: ValidateBlockFieldsOptions | undefined,
  issues: FieldValidationIssue[],
): void {
  if (!Array.isArray(value)) return;
  const resolved = resolveFieldBlocks(field, options?.blocks);
  const bySlug = new Map(resolved.map((b) => [b.slug, b]));

  value.forEach((item, index) => {
    const itemPath = `${path}.${index}`;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      issues.push({ field: itemPath, message: "Invalid block item" });
      return;
    }
    const record = item as Record<string, unknown>;
    const blockType = typeof record.blockType === "string" ? record.blockType : undefined;
    const blockDef = blockType ? bySlug.get(blockType) : undefined;
    if (!blockDef?.fields) return;
    const variant = record.variant ?? blockDef.variants?.[0]?.slug;
    validateInsideBlock(
      blockDef.fields,
      record,
      itemPath,
      doc,
      options,
      {
        ...(variant !== undefined ? { variant } : {}),
        block: { type: blockDef.slug, variant },
      },
      issues,
    );
  });
}

function walkContainerFields(
  fields: ReadonlyArray<Field>,
  data: Record<string, unknown>,
  basePath: string,
  doc: Record<string, unknown>,
  options: ValidateBlockFieldsOptions | undefined,
  issues: FieldValidationIssue[],
  onlyPresentTopLevel: boolean,
): void {
  for (const field of fields) {
    const type = field.type as string;
    if (type === "row" && "fields" in field && Array.isArray(field.fields)) {
      walkContainerFields(field.fields as Field[], data, basePath, doc, options, issues, onlyPresentTopLevel);
      continue;
    }
    if (!("name" in field) || !field.name) continue;
    const name = field.name;
    if (onlyPresentTopLevel && !(name in data)) continue;

    const path = basePath ? `${basePath}.${name}` : name;
    const value = data[name];

    if (type === "blocks") {
      validateBlocksArray(field, value, path, doc, options, issues);
    } else if (type === "object" && "fields" in field && Array.isArray(field.fields) && value && typeof value === "object" && !Array.isArray(value)) {
      walkContainerFields(field.fields as Field[], value as Record<string, unknown>, path, doc, options, issues, false);
    } else if (type === "array" && "fields" in field && Array.isArray(field.fields) && Array.isArray(value)) {
      value.forEach((row, index) => {
        if (row && typeof row === "object" && !Array.isArray(row)) {
          walkContainerFields(field.fields as Field[], row as Record<string, unknown>, `${path}.${index}`, doc, options, issues, false);
        }
      });
    }
  }
}

/**
 * Validates fields inside `blocks` (including `blockReferences` and nested
 * `blocks`/`object`/`array` containers). Fields hidden by `admin.condition`
 * are skipped.
 */
export function validateBlockFields(
  fields: ReadonlyArray<Field>,
  data: Record<string, unknown>,
  options?: ValidateBlockFieldsOptions & { onlyPresentFields?: boolean },
): FieldValidationIssue[] {
  const issues: FieldValidationIssue[] = [];
  const doc = options?.doc ?? data;
  walkContainerFields(fields, data, "", doc, options, issues, Boolean(options?.onlyPresentFields));
  return issues;
}

/**
 * Validates block fields and throws a 400 {@link ServiceError} with `errors`
 * formatted for both HTTP clients and the Admin form error summary.
 */
export function assertValidBlockFields(
  fields: ReadonlyArray<Field>,
  data: Record<string, unknown>,
  options?: ValidateBlockFieldsOptions & { onlyPresentFields?: boolean },
): void {
  const errors = validateBlockFields(fields, data, options);
  if (errors.length === 0) return;

  const first = errors[0];
  const message =
    errors.length === 1
      ? `${first.field}: ${first.message}.`
      : `Validation failed: ${errors.map((e) => `${e.field}: ${e.message}`).join("; ")}.`;

  throw new ServiceError(400, {
    error: true,
    code: "VALIDATION_ERROR",
    message,
    fields: errors.map((e) => e.field),
    errors,
  });
}
