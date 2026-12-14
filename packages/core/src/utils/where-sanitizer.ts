import { WhereClause } from './parse-where.js';
import type { Field } from '../types/index.js';

const NEVER_FILTERABLE_TYPES = [
  'password',
  'richText',
  'json',
  'file',
  'image',
  'join',
  'collapsible'
];

const SYSTEM_FILTERABLE_FIELDS = new Set([
  'id',
  'createdAt',
  'updatedAt',
  'createdBy',
  'updatedBy',
  'folderId',
  'filename',
  'originalFilename',
  'mimeType',
  'filesize',
  'url',
  'width',
  'height',
  'aspectRatio',
  'blurhash',
  'alt',
  'caption',
]);

/** Why a field in a `where` filter cannot be used. */
export type RejectedWhereReason = 'unknown' | 'not-filterable';

export interface RejectedWhereField {
  field: string;
  reason: RejectedWhereReason;
}

export interface WhereAnalysis {
  /** The filter with every unusable condition removed. */
  where: WhereClause;
  /** The conditions that were removed, so callers can reject or report them. */
  rejected: RejectedWhereField[];
}

/**
 * Sanitizes a WhereClause by stripping out any fields that:
 * 1. Do not exist in the schema.
 * 2. Have admin.filterable === false.
 * 3. Are of a type that is never filterable (e.g. password, richText).
 *
 * This drops conditions silently. Prefer {@link analyzeWhereClause} when the
 * caller should know what was dropped.
 */
export function sanitizeWhereClause(where: WhereClause, fields: Field[]): WhereClause {
  return analyzeWhereClause(where, fields).where;
}

/**
 * Like {@link sanitizeWhereClause}, but also says which conditions were removed
 * and why. A filter whose field was removed matches more documents than the
 * caller asked for, so a typo'd field name is worth telling them about.
 */
export function analyzeWhereClause(where: WhereClause, fields: Field[]): WhereAnalysis {
  const rejected: RejectedWhereField[] = [];
  // Build a fast lookup map for fields, including nested fields if needed.
  // For simplicity, we just look at top-level fields for now, as the DSL is flat.
  // If the DSL supports nested properties (e.g., block fields), we'd need a deep lookup.
  const fieldMap = new Map<string, Field>();
  
  function addFieldsToMap(fList: Field[], prefix = '') {
    for (const f of fList) {
      if ('name' in f && f.name) {
        fieldMap.set(prefix + f.name, f as Field);
      }
      // If we support filtering inside groups/rows, we would recurse here.
      // But for now, let's just do top-level.
      if (f.type === 'object' || f.type === 'row' || f.type === 'array') {
        if ('fields' in f && Array.isArray(f.fields)) {
          addFieldsToMap(f.fields as Field[], f.type === 'object' || f.type === 'array' ? `${prefix}${(f as any).name}.` : prefix);
        }
      }
    }
  }
  
  addFieldsToMap(fields);

  function walk(node: WhereClause): WhereClause {
    const result: WhereClause = {};

    for (const [key, value] of Object.entries(node)) {
      const upperKey = key.toUpperCase();
      if (upperKey === 'AND' || upperKey === 'OR' || upperKey === 'NOT') {
        if (Array.isArray(value)) {
          const processed = value.map(v => walk(v)).filter(v => Object.keys(v).length > 0);
          if (processed.length > 0) {
            result[upperKey as 'AND' | 'OR' | 'NOT'] = processed;
          }
        } else if (typeof value === 'object' && value !== null) {
          const processed = walk(value as WhereClause);
          if (Object.keys(processed).length > 0) {
            result[upperKey as 'NOT'] = processed;
          }
        }
        continue;
      }

      // System fields are always allowed
      if (SYSTEM_FILTERABLE_FIELDS.has(key)) {
        result[key] = value;
        continue;
      }
      const fieldDef = fieldMap.get(key);

      if (!fieldDef) {
        rejected.push({ field: key, reason: 'unknown' }); // Field doesn't exist
        continue;
      }
      if (
        fieldDef.admin?.filterable === false || // Explicitly opted out
        NEVER_FILTERABLE_TYPES.includes(fieldDef.type) // Never filterable type
      ) {
        rejected.push({ field: key, reason: 'not-filterable' });
        continue;
      }

      // Keep the field
      result[key] = value;
    }

    return result;
  }

  return { where: walk(where), rejected };
}

/**
 * A message an API client can act on, naming each rejected field.
 * Example: `Cannot filter on "staus" (no such field) or "password" (not filterable).`
 */
export function describeRejectedWhere(rejected: readonly RejectedWhereField[]): string {
  const parts = rejected.map(({ field, reason }) =>
    `"${field}" (${reason === 'unknown' ? 'no such field' : 'not filterable'})`,
  );
  const joined =
    parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} or ${parts[parts.length - 1]}`;
  return `Cannot filter on ${joined}.`;
}
