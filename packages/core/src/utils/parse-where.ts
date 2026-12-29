/**
 * Dyrected Where Clause DSL — shared query language across all database adapters.
 *
 * Adapters translate this DSL into their native format:
 *   - SQL adapters (SQLite, Postgres, MySQL): use parseSqlWhere()
 *   - MongoDB adapter: use parseMongoWhere()
 *   - Future adapters: implement their own translator against WhereClause
 *
 * Exhaustive operator handling is enforced at compile time via `assertNever`,
 * so adding a new operator without handling it will produce a TypeScript error
 * in every adapter translator.
 */

import { assertFieldName } from './field-name.js';

// ─── DSL Types ──────────────────────────────────────────────────────────────

export type WhereOperatorName =
  | 'equals'
  | 'not_equals'
  | 'not'
  | 'ne'
  | 'not_equal'
  | 'notEquals'
  | 'in'
  | 'not_in'
  | 'gt'
  | 'greater_than'
  | 'gte'
  | 'greater_than_equal'
  | 'greater_than_or_equal'
  | 'lt'
  | 'less_than'
  | 'lte'
  | 'less_than_equal'
  | 'less_than_or_equal'
  | 'contains'
  | 'not_contains'
  | 'like'
  | 'starts_with'
  | 'exists';

export type WhereOperator =
  | { equals: any }
  | { not_equals: any }
  | { not: any }
  | { ne: any }
  | { not_equal: any }
  | { notEquals: any }
  | { in: any[] }
  | { not_in: any[] }
  | { gt: any }
  | { greater_than: any }
  | { gte: any }
  | { greater_than_equal: any }
  | { greater_than_or_equal: any }
  | { lt: any }
  | { less_than: any }
  | { lte: any }
  | { less_than_equal: any }
  | { less_than_or_equal: any }
  | { contains: string }
  | { not_contains: string }
  | { like: string }
  | { starts_with: string }
  | { exists: boolean };

/** Top-level where clause. Fields map to operator objects or shorthand scalar values. */
export type WhereClause = {
  [field: string]: WhereOperator | any;
  OR?: WhereClause[] | readonly WhereClause[];
  or?: WhereClause[] | readonly WhereClause[];
  AND?: WhereClause[] | readonly WhereClause[];
  and?: WhereClause[] | readonly WhereClause[];
  NOT?: WhereClause[] | readonly WhereClause[] | WhereClause;
  not?: WhereClause[] | readonly WhereClause[] | WhereClause;
};

/** Compile-time exhaustiveness guard. Any unhandled operator becomes a type error. */
function assertNever(op: never, context: string): never {
  throw new Error(`[dyrected/core] Unhandled where operator "${op}" in ${context}`);
}

// ─── SQL Translator ─────────────────────────────────────────────────────────
//  Used by: @dyrected/db-sqlite, @dyrected/db-postgres, @dyrected/db-mysql

export interface SqlWhereResult {
  sql: string;
  params: any[];
}

export interface ParseSqlWhereOptions {
  /**
   * Fields declared as lists (`multiSelect`, or `hasMany: true` fields).
   * For these fields, `in` matches when any element is in the target values,
   * and `not_in` matches when no element is in the target values (including empty/null).
   */
  listFields?: ReadonlySet<string> | ReadonlyArray<string>;
  /**
   * Returns the raw JSON SQL expression for a field (preserving array type).
   * Defaults to `getJsonField(field)` when omitted.
   */
  getJsonRawField?: (field: string) => string;
  /** SQL dialect for list membership expressions. Defaults to `'postgres'` for `'pg'`, else `'sqlite'`. */
  dialect?: 'sqlite' | 'postgres' | 'mysql';
}

/**
 * Returns the names of fields declared as JSON lists (`multiSelect` or `hasMany: true`).
 */
export function getListFields(
  fields: ReadonlyArray<{ name?: string; type?: string; hasMany?: boolean }> | undefined,
): Set<string> {
  const list = new Set<string>();
  for (const f of fields ?? []) {
    if (f.name && (f.type === 'multiSelect' || Boolean(f.hasMany))) {
      list.add(f.name);
    }
  }
  return list;
}

/**
 * Returns the names of fields declared as `url`, which may store either a plain
 * string or an object `{ url, label, ... }`.
 */
export function getUrlFields(
  fields: ReadonlyArray<{ name?: string; type?: string }> | undefined,
): Set<string> {
  const urls = new Set<string>();
  for (const f of fields ?? []) {
    if (f.name && f.type === 'url') {
      urls.add(f.name);
    }
  }
  return urls;
}

/**
 * Escapes `!`, `%` and `_` so user input is matched literally by SQL `LIKE`.
 * `!` is the ESCAPE char because a backslash literal differs between MySQL and
 * standard-conforming dialects.
 */
function escapeLike(value: string): string {
  return value.replace(/[!%_]/g, '!$&');
}

/** Escapes regex metacharacters so user input is matched literally by `$regex`. */
function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Translates a WhereClause into a parameterized SQL WHERE fragment.
 *
 * @param where         The Dyrected where DSL object
 * @param getJsonField  Returns the SQL expression for a JSON-stored field (dialect-specific):
 *                        SQLite:   (f) => `json_extract(data, '$.${f}')`
 *                        Postgres: (f) => `data->>'${f}'`
 *                        MySQL:    (f) => `JSON_UNQUOTE(JSON_EXTRACT(data, '$.${f}'))`
 * @param placeholder   '?' for SQLite/MySQL, 'pg' for auto-incrementing Postgres $1/$2/…
 */
export function parseSqlWhere(
  where: WhereClause,
  getJsonField: (field: string) => string,
  placeholder: '?' | 'pg' = '?',
  /**
   * SQL keyword used for `contains`/`starts_with`. Postgres `LIKE` is
   * case-sensitive, so the Postgres adapter defaults to `'ILIKE'` to keep substring
   * matching case-insensitive like SQLite and MySQL.
   */
  likeOperator: 'LIKE' | 'ILIKE' = placeholder === 'pg' ? 'ILIKE' : 'LIKE',
  options?: ParseSqlWhereOptions,
): SqlWhereResult {
  const params: any[] = [];
  let pgIndex = 1;
  const listFieldSet =
    options?.listFields instanceof Set
      ? options.listFields
      : new Set(options?.listFields ?? []);
  const dialect = options?.dialect ?? (placeholder === 'pg' ? 'postgres' : 'sqlite');

  function next(): string {
    return placeholder === 'pg' ? `$${pgIndex++}` : '?';
  }

  function col(field: string): string {
    // Adapters write the field into the SQL, so it is checked here for all of them.
    return field === 'id' ? 'id' : getJsonField(assertFieldName(field));
  }

  function rawCol(field: string): string {
    if (field === 'id') return 'id';
    const safeField = assertFieldName(field);
    return options?.getJsonRawField ? options.getJsonRawField(safeField) : getJsonField(safeField);
  }

  function buildListMembership(field: string, vals: any[], negate: boolean): string {
    if (vals.length === 0) return negate ? '1=1' : '1=0';
    const rc = rawCol(field);

    if (dialect === 'postgres') {
      const placeholders = vals.map((v) => {
        params.push(v === null || v === undefined ? v : String(v));
        return next();
      });
      const expr = `CASE WHEN jsonb_typeof(${rc}) = 'array' THEN EXISTS (SELECT 1 FROM jsonb_array_elements_text(${rc}) AS _el WHERE _el IN (${placeholders.join(', ')})) ELSE false END`;
      return negate ? `NOT (${expr})` : `(${expr})`;
    }

    if (dialect === 'mysql') {
      const clauses = vals.map((v) => {
        params.push(JSON.stringify(v));
        return `JSON_CONTAINS(${rc}, ${next()})`;
      });
      const expr = `COALESCE(JSON_TYPE(${rc}) = 'ARRAY' AND (${clauses.join(' OR ')}), 0)`;
      return negate ? `NOT (${expr})` : `(${expr})`;
    }

    // sqlite
    const placeholders = vals.map((v) => {
      if (typeof v === 'boolean') {
        params.push(v ? 1 : 0);
      } else {
        params.push(v);
      }
      return next();
    });
    const expr = `CASE WHEN json_valid(${rc}) AND json_type(${rc}) = 'array' THEN EXISTS (SELECT 1 FROM json_each(${rc}) WHERE json_each.value IN (${placeholders.join(', ')})) ELSE 0 END = 1`;
    return negate ? `NOT (${expr})` : `(${expr})`;
  }

  /**
   * Case-insensitive pattern match. `ILIKE` is natively insensitive. For plain `LIKE`
   * we lower both sides explicitly: MySQL's `JSON_UNQUOTE` yields a binary-collated
   * string (case-sensitive) and SQLite's `LIKE` only folds ASCII-range case.
   */
  function buildLike(column: string, pattern: string, escaped = false): string {
    const esc = escaped ? ` ESCAPE '!'` : '';
    if (placeholder === 'pg') {
      params.push(pattern);
      return `(${column})::text ${likeOperator} ${next()}${esc}`;
    }
    if (likeOperator === 'ILIKE') {
      params.push(pattern);
      return `${column} ILIKE ${next()}${esc}`;
    }
    params.push(pattern.toLowerCase());
    return `LOWER(${column}) LIKE ${next()}${esc}`;
  }

  /** Negated case-insensitive pattern match that also keeps NULL/missing rows. */
  function buildNotLike(column: string, pattern: string, escaped = false): string {
    const esc = escaped ? ` ESCAPE '!'` : '';
    if (placeholder === 'pg') {
      params.push(pattern);
      return `(${column} IS NULL OR (${column})::text NOT ${likeOperator} ${next()}${esc})`;
    }
    if (likeOperator === 'ILIKE') {
      params.push(pattern);
      return `(${column} IS NULL OR ${column} NOT ILIKE ${next()}${esc})`;
    }
    params.push(pattern.toLowerCase());
    return `(${column} IS NULL OR LOWER(${column}) NOT LIKE ${next()}${esc})`;
  }

  function buildOperator(field: string, value: WhereOperator | any): string {
    const c = col(field);
    const isList = listFieldSet.has(field);
    const isJsonExtract =
      c.startsWith('data->>') ||
      c.startsWith('json_extract(') ||
      c.startsWith('JSON_UNQUOTE(');

    // Shorthand scalar: { slug: 'hello' } → treat as equals
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      if (value === null) {
        return `${c} IS NULL`;
      }
      if (value === '' && placeholder === 'pg') {
        params.push('');
        return `(${c})::text = ${next()}`;
      }
      if (typeof value === 'boolean') {
        // Same binding as `equals`: 1/0 for '?' dialects, text only for Postgres JSON extraction.
        params.push(placeholder === '?' ? (value ? 1 : 0) : isJsonExtract ? String(value) : value);
      } else {
        params.push(value);
      }
      return `${c} = ${next()}`;
    }

    const entries = Object.entries(value);
    if (entries.length !== 1) {
      // Multiple keys inside an operator object — treat as AND of conditions on same field
      return entries
        .map(([op, operand]) => buildSingleOp(c, field, isList, op as WhereOperatorName, operand))
        .join(' AND ');
    }

    const [op, operand] = entries[0];
    return buildSingleOp(c, field, isList, op as WhereOperatorName, operand);
  }

  function buildSingleOp(c: string, field: string, isList: boolean, op: WhereOperatorName, operand: any): string {
    const isJsonExtract =
      c.startsWith('data->>') ||
      c.startsWith('json_extract(') ||
      c.startsWith('JSON_UNQUOTE(');

    switch (op) {
      case 'equals':
        if (operand === null) {
          return `${c} IS NULL`;
        }
        if (operand === '' && placeholder === 'pg') {
          params.push('');
          return `(${c})::text = ${next()}`;
        }
        if (typeof operand === 'boolean') {
          if (placeholder === '?') {
            params.push(operand ? 1 : 0);
          } else if (isJsonExtract) {
            params.push(String(operand));
          } else {
            params.push(operand);
          }
        } else {
          params.push(operand);
        }
        return `${c} = ${next()}`;

      case 'not_equals':
      case 'not':
      case 'ne':
      case 'not_equal':
      case 'notEquals':
        if (operand === null) {
          return `${c} IS NOT NULL`;
        }
        if (operand === '' && placeholder === 'pg') {
          params.push('');
          return `(${c})::text != ${next()}`;
        }
        if (typeof operand === 'boolean') {
          if (placeholder === '?') {
            params.push(operand ? 1 : 0);
          } else if (isJsonExtract) {
            params.push(String(operand));
          } else {
            params.push(operand);
          }
          return `${c} != ${next()}`;
        }
        if (Array.isArray(operand)) {
          if (isList) return buildListMembership(field, operand, true);
          if (operand.length === 0) return '1=1';
          const placeholders = operand.map((v) => {
            if (typeof v === 'boolean') {
              if (placeholder === '?') {
                params.push(v ? 1 : 0);
              } else if (isJsonExtract) {
                params.push(String(v));
              } else {
                params.push(v);
              }
            } else {
              params.push(v);
            }
            return next();
          });
          return `${c} NOT IN (${placeholders.join(', ')})`;
        }
        if (typeof operand === 'object') {
          const innerEntries = Object.entries(operand);
          if (innerEntries.length === 0) return '1=1';
          const innerSql = innerEntries
            .map(([innerOp, innerOperand]) => buildSingleOp(c, field, isList, innerOp as WhereOperatorName, innerOperand))
            .join(' AND ');
          return `NOT (${innerSql})`;
        }
        params.push(operand);
        return `${c} != ${next()}`;

      case 'in': {
        const vals: any[] = Array.isArray(operand) ? operand : [operand];
        if (isList) return buildListMembership(field, vals, false);
        if (vals.length === 0) return '1=0'; // IN () is invalid SQL
        const placeholders = vals.map((v) => {
          if (typeof v === 'boolean') {
            if (placeholder === '?') {
              params.push(v ? 1 : 0);
            } else if (isJsonExtract) {
              params.push(String(v));
            } else {
              params.push(v);
            }
          } else {
            params.push(v);
          }
          return next();
        });
        return `${c} IN (${placeholders.join(', ')})`;
      }

      case 'not_in': {
        const vals: any[] = Array.isArray(operand) ? operand : [operand];
        if (isList) return buildListMembership(field, vals, true);
        if (vals.length === 0) return '1=1';
        const placeholders = vals.map((v) => {
          params.push(typeof v === 'boolean' && isJsonExtract ? String(v) : v);
          return next();
        });
        return `${c} NOT IN (${placeholders.join(', ')})`;
      }

      case 'gt':
      case 'greater_than':
        params.push(operand);
        return `${c} > ${next()}`;

      case 'gte':
      case 'greater_than_equal':
      case 'greater_than_or_equal':
        params.push(operand);
        return `${c} >= ${next()}`;

      case 'lt':
      case 'less_than':
        params.push(operand);
        return `${c} < ${next()}`;

      case 'lte':
      case 'less_than_equal':
      case 'less_than_or_equal':
        params.push(operand);
        return `${c} <= ${next()}`;

      case 'like':
        return buildLike(c, `%${String(operand)}%`);

      case 'contains':
        return buildLike(c, `%${escapeLike(String(operand))}%`, true);

      case 'not_contains':
        return buildNotLike(c, `%${escapeLike(String(operand))}%`, true);

      case 'starts_with':
        return buildLike(c, `${escapeLike(String(operand))}%`, true);

      case 'exists':
        return operand ? `${c} IS NOT NULL` : `${c} IS NULL`;

      default:
        // If you hit this, you added an operator to WhereOperatorName but forgot to handle it here.
        return assertNever(op, 'parseSqlWhere');
    }
  }

  function buildClause(w: WhereClause): string {
    const parts: string[] = [];
    for (const [field, value] of Object.entries(w)) {
      const upperField = field.toUpperCase();
      if (upperField === 'OR' && Array.isArray(value)) {
        const sub = (value as WhereClause[]).map((v) => `(${buildClause(v)})`).join(' OR ');
        parts.push(`(${sub})`);
      } else if (upperField === 'AND' && Array.isArray(value)) {
        const sub = (value as WhereClause[]).map((v) => `(${buildClause(v)})`).join(' AND ');
        parts.push(`(${sub})`);
      } else if (upperField === 'NOT') {
        if (Array.isArray(value)) {
          const sub = (value as WhereClause[]).map((v) => `(${buildClause(v)})`).join(' AND ');
          parts.push(`(NOT (${sub}))`);
        } else if (
          typeof value === 'object' &&
          value !== null &&
          !('equals' in value || 'not_equals' in value || 'not' in value || 'ne' in value || 'not_equal' in value || 'notEquals' in value || 'in' in value || 'not_in' in value || 'gt' in value || 'gte' in value || 'lt' in value || 'lte' in value || 'contains' in value || 'not_contains' in value || 'like' in value || 'starts_with' in value || 'exists' in value)
        ) {
          parts.push(`(NOT (${buildClause(value)}))`);
        } else {
          parts.push(buildOperator(field, value));
        }
      } else {
        parts.push(buildOperator(field, value));
      }
    }
    return parts.length ? parts.join(' AND ') : '1=1';
  }

  const sql = buildClause(where);
  return { sql, params };
}

// ─── MongoDB Translator ──────────────────────────────────────────────────────
//  Used by: @dyrected/db-mongodb

export interface ParseMongoWhereOptions {
  /**
   * Fields declared as `url`. These may store either a plain string or an object
   * `{ type, url, label }`, so filters check both `field` and `field.url`.
   */
  urlFields?: ReadonlySet<string> | ReadonlyArray<string>;
}

/**
 * Translates a WhereClause into a MongoDB filter object.
 * Handles nested OR/AND via $or/$and, and all operators via $eq/$in/$gt etc.
 */
export function parseMongoWhere(
  where: WhereClause,
  options?: ParseMongoWhereOptions,
): Record<string, any> {
  const urlFieldSet =
    options?.urlFields instanceof Set
      ? options.urlFields
      : new Set(options?.urlFields ?? []);

  function buildUrlCondition(field: string, op: WhereOperatorName, operand: any): Record<string, any> {
    const urlPath = `${field}.url`;
    switch (op) {
      case 'equals':
        if (operand === null) return { [field]: { $eq: null } };
        return { $or: [{ [field]: { $eq: operand } }, { [urlPath]: { $eq: operand } }] };
      case 'not_equals':
      case 'not':
      case 'ne':
      case 'not_equal':
      case 'notEquals':
        if (operand === null) return { [field]: { $ne: null } };
        if (Array.isArray(operand)) {
          return { $and: [{ [field]: { $nin: operand } }, { [urlPath]: { $nin: operand } }] };
        }
        if (typeof operand === 'object') {
          return { $nor: [buildOperator(field, operand)] };
        }
        return { $and: [{ [field]: { $ne: operand } }, { [urlPath]: { $ne: operand } }] };
      case 'in': {
        const vals = Array.isArray(operand) ? operand : [operand];
        return { $or: [{ [field]: { $in: vals } }, { [urlPath]: { $in: vals } }] };
      }
      case 'not_in': {
        const vals = Array.isArray(operand) ? operand : [operand];
        return { $and: [{ [field]: { $nin: vals } }, { [urlPath]: { $nin: vals } }] };
      }
      case 'contains':
      case 'like': {
        const regex = { $regex: escapeRegex(String(operand)), $options: 'i' };
        return { $or: [{ [field]: regex }, { [urlPath]: regex }] };
      }
      case 'not_contains': {
        const notRegex = { $not: { $regex: escapeRegex(String(operand)), $options: 'i' } };
        return { $and: [{ [field]: notRegex }, { [urlPath]: notRegex }] };
      }
      case 'starts_with': {
        const regex = { $regex: `^${escapeRegex(String(operand))}`, $options: 'i' };
        return { $or: [{ [field]: regex }, { [urlPath]: regex }] };
      }
      default:
        return buildSingleOp(field, op, operand);
    }
  }

  function buildOperator(field: string, value: WhereOperator | any): Record<string, any> {
    // A name such as `$expr` would be read as a MongoDB operator.
    assertFieldName(field);
    const isUrl = urlFieldSet.has(field);
    // Shorthand scalar
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      if (isUrl && value !== null) {
        return { $or: [{ [field]: { $eq: value } }, { [`${field}.url`]: { $eq: value } }] };
      }
      return { [field]: { $eq: value } };
    }

    const entries = Object.entries(value);
    if (isUrl) {
      if (entries.length === 1) {
        const [op, operand] = entries[0];
        return buildUrlCondition(field, op as WhereOperatorName, operand);
      }
      return {
        $and: entries.map(([op, operand]) => buildUrlCondition(field, op as WhereOperatorName, operand)),
      };
    }

    if (entries.length !== 1) {
      // Multiple operators on same field — merge into one field condition
      const merged: Record<string, any> = {};
      for (const [op, operand] of entries) {
        Object.assign(merged, buildSingleOp(field, op as WhereOperatorName, operand)[field]);
      }
      return { [field]: merged };
    }

    const [op, operand] = entries[0];
    return buildSingleOp(field, op as WhereOperatorName, operand);
  }

  function buildSingleOp(field: string, op: WhereOperatorName, operand: any): Record<string, any> {
    switch (op) {
      case 'equals':
        return { [field]: { $eq: operand } };

      case 'not_equals':
      case 'not':
      case 'ne':
      case 'not_equal':
      case 'notEquals': {
        if (Array.isArray(operand)) {
          return { [field]: { $nin: operand } };
        }
        if (typeof operand === 'object' && operand !== null) {
          const innerEntries = Object.entries(operand);
          if (innerEntries.length === 1) {
            const [innerOp, innerOperand] = innerEntries[0];
            const inner = buildSingleOp(field, innerOp as WhereOperatorName, innerOperand)[field];
            return { [field]: { $not: inner } };
          }
          const merged: Record<string, any> = {};
          for (const [innerOp, innerOperand] of innerEntries) {
            Object.assign(merged, buildSingleOp(field, innerOp as WhereOperatorName, innerOperand)[field]);
          }
          return { [field]: { $not: merged } };
        }
        return { [field]: { $ne: operand } };
      }

      case 'in':
        return { [field]: { $in: Array.isArray(operand) ? operand : [operand] } };

      case 'not_in':
        return { [field]: { $nin: Array.isArray(operand) ? operand : [operand] } };

      case 'gt':
      case 'greater_than':
        return { [field]: { $gt: operand } };

      case 'gte':
      case 'greater_than_equal':
      case 'greater_than_or_equal':
        return { [field]: { $gte: operand } };

      case 'lt':
      case 'less_than':
        return { [field]: { $lt: operand } };

      case 'lte':
      case 'less_than_equal':
      case 'less_than_or_equal':
        return { [field]: { $lte: operand } };

      case 'contains':
      case 'like':
        return { [field]: { $regex: escapeRegex(String(operand)), $options: 'i' } };

      case 'not_contains':
        return { [field]: { $not: { $regex: escapeRegex(String(operand)), $options: 'i' } } };

      case 'starts_with':
        return { [field]: { $regex: `^${escapeRegex(String(operand))}`, $options: 'i' } };

      case 'exists':
        return { [field]: { $exists: operand } };

      default:
        // Compile-time exhaustiveness: adding an operator without handling it here = build error.
        return assertNever(op, 'parseMongoWhere');
    }
  }

  function buildClause(w: WhereClause): Record<string, any> {
    const conditions: Record<string, any>[] = [];

    for (const [field, value] of Object.entries(w)) {
      const upperField = field.toUpperCase();
      if (upperField === 'OR' && Array.isArray(value)) {
        conditions.push({ $or: (value as WhereClause[]).map(buildClause) });
      } else if (upperField === 'AND' && Array.isArray(value)) {
        conditions.push({ $and: (value as WhereClause[]).map(buildClause) });
      } else if (upperField === 'NOT') {
        if (Array.isArray(value)) {
          conditions.push({ $nor: (value as WhereClause[]).map(buildClause) });
        } else if (
          typeof value === 'object' &&
          value !== null &&
          !('equals' in value || 'not_equals' in value || 'not' in value || 'ne' in value || 'not_equal' in value || 'notEquals' in value || 'in' in value || 'not_in' in value || 'gt' in value || 'gte' in value || 'lt' in value || 'lte' in value || 'contains' in value || 'not_contains' in value || 'like' in value || 'starts_with' in value || 'exists' in value)
        ) {
          conditions.push({ $nor: [buildClause(value)] });
        } else {
          conditions.push(buildOperator(field, value));
        }
      } else {
        conditions.push(buildOperator(field, value));
      }
    }

    if (conditions.length === 0) return {};
    if (conditions.length === 1) return conditions[0];
    return { $and: conditions };
  }

  return buildClause(where);
}


const COMPARISON_OPERATORS = new Set([
  'equals', 'not_equals', 'not', 'ne', 'not_equal', 'notEquals', 'in', 'not_in',
  'gt', 'greater_than', 'gte', 'greater_than_equal', 'greater_than_or_equal',
  'lt', 'less_than', 'lte', 'less_than_equal', 'less_than_or_equal',
]);

const NUMERIC_STRING = /^-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?$/;

/**
 * Gives where-clause values the type their field declares, so every adapter compares them the same way.
 *
 * - Boolean fields: the strings "true"/"false" become booleans. Adapters bind booleans natively
 *   (1/0, `true`, BSON bool), but a client that sends the string `"true"` would otherwise match
 *   nothing on some adapters and the wrong rows on others (Postgres serializes any non-`true`
 *   value to `false` for a boolean column).
 * - Number and money fields: numeric strings such as `"10"` become numbers. A query string always
 *   arrives as text, and comparing a stored number with text matches nothing on SQLite and MongoDB.
 *   Text that is not a plain number, and the `like`, `contains` and `starts_with` operators, are
 *   left alone.
 *
 * Fields the schema does not declare as one of these types are left untouched.
 */
export function coerceTypedWhere(
  where: WhereClause,
  fields: ReadonlyArray<{ name?: string; type?: string }> | undefined,
): WhereClause {
  const coercers = new Map<string, (v: unknown) => unknown>();
  const toBool = (v: unknown) => (v === 'true' ? true : v === 'false' ? false : v);
  const toNumber = (v: unknown) => (typeof v === 'string' && NUMERIC_STRING.test(v) ? Number(v) : v);
  for (const f of fields ?? []) {
    if (!f.name) continue;
    if (f.type === 'boolean') coercers.set(f.name, toBool);
    else if (f.type === 'number' || f.type === 'money') coercers.set(f.name, toNumber);
  }
  if (coercers.size === 0) return where;

  const walk = (node: any): any => {
    if (Array.isArray(node)) return node.map(walk);
    if (!node || typeof node !== 'object') return node;
    const out: Record<string, any> = {};
    for (const [key, value] of Object.entries(node)) {
      const coerce = coercers.get(key);
      if (key.toUpperCase() === 'AND' || key.toUpperCase() === 'OR' || key.toUpperCase() === 'NOT') {
        out[key] = walk(value);
      } else if (coerce) {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          out[key] = Object.fromEntries(
            Object.entries(value).map(([op, operand]) => [
              op,
              !COMPARISON_OPERATORS.has(op) && coerce === toNumber
                ? operand
                : Array.isArray(operand) ? operand.map(coerce) : coerce(operand),
            ]),
          );
        } else {
          out[key] = Array.isArray(value) ? value : coerce(value);
        }
      } else {
        out[key] = value;
      }
    }
    return out;
  };
  return walk(where);
}

/** @deprecated Use {@link coerceTypedWhere}, which also coerces number and money values. */
export const coerceBooleanWhere = coerceTypedWhere;
