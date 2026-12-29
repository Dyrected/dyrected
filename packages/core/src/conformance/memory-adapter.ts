import type { DatabaseAdapter, PaginatedResult } from '../types/index.js';
import { DuplicateKeyError } from '../utils/errors.js';

/**
 * Stateful in-memory adapter for testing.
 * Supports where clause filtering via parseSqlWhere logic for correctness in tests.
 */
export class InMemoryAdapter implements DatabaseAdapter {
  private store: Record<string, Record<string, any>> = {};

  private getValue(doc: any, field: string) {
    if (!field.includes(".")) return doc[field];
    return field.split(".").reduce((value, segment) => value?.[segment], doc);
  }

  private getCollection(slug: string): Record<string, any> {
    if (!this.store[slug]) this.store[slug] = {};
    return this.store[slug];
  }

  /** Seed data for tests without going through the create lifecycle. */
  seed(collection: string, docs: any[]) {
    const col = this.getCollection(collection);
    for (const doc of docs) {
      col[doc.id] = doc;
    }
  }

  private matchesWhere(doc: any, where: any): boolean {
    if (!where) return true;
    for (const [field, condition] of Object.entries(where)) {
      if (field === 'OR' && Array.isArray(condition)) {
        if (!(condition as any[]).some((sub) => this.matchesWhere(doc, sub))) return false;
        continue;
      }
      if (field === 'AND' && Array.isArray(condition)) {
        if (!(condition as any[]).every((sub) => this.matchesWhere(doc, sub))) return false;
        continue;
      }

      if ((field === 'NOT' || field === 'not') && (Array.isArray(condition) || typeof condition === 'object')) {
        const items = Array.isArray(condition) ? condition : [condition];
        if (items.some((sub) => this.matchesWhere(doc, sub))) return false;
        continue;
      }

      const docVal = this.getValue(doc, field);
      if (typeof condition !== 'object' || condition === null) {
        if (docVal !== condition) return false;
        continue;
      }

      for (const [op, operand] of Object.entries(condition as object)) {
      switch (op) {
        case 'equals':      if (docVal !== operand) return false; break;
        case 'not_equals':
        case 'not':
        case 'ne':
        case 'not_equal':
        case 'notEquals':
          if (Array.isArray(operand)) {
            if (operand.includes(docVal)) return false;
          } else if (typeof operand === 'object' && operand !== null) {
            const innerMatches = Object.entries(operand).every(([innerOp, innerOperand]) => {
              switch (innerOp) {
                case 'equals': return docVal === innerOperand;
                case 'not_equals': case 'not': return docVal !== innerOperand;
                case 'in':
                  return Array.isArray(innerOperand) && (Array.isArray(docVal) ? docVal.some((v) => innerOperand.includes(v)) : innerOperand.includes(docVal));
                case 'not_in':
                  return Array.isArray(innerOperand) && (Array.isArray(docVal) ? !docVal.some((v) => innerOperand.includes(v)) : !innerOperand.includes(docVal));
                case 'contains': case 'like': return typeof docVal === 'string' && docVal.toLowerCase().includes(String(innerOperand).toLowerCase());
                case 'not_contains': return typeof docVal !== 'string' || !docVal.toLowerCase().includes(String(innerOperand).toLowerCase());
                case 'starts_with': return typeof docVal === 'string' && docVal.startsWith(innerOperand as string);
                case 'gt': case 'greater_than': return docVal > (innerOperand as any);
                case 'gte': case 'greater_than_equal': return docVal >= (innerOperand as any);
                case 'lt': case 'less_than': return docVal < (innerOperand as any);
                case 'lte': case 'less_than_equal': return docVal <= (innerOperand as any);
                case 'exists': return innerOperand ? docVal != null : docVal == null;
                default: return docVal === innerOperand;
              }
            });
            if (innerMatches) return false;
          } else {
            if (docVal === operand) return false;
          }
          break;
        case 'in':
          if (!Array.isArray(operand)) return false;
          if (Array.isArray(docVal)) {
            if (!docVal.some((v) => operand.includes(v))) return false;
          } else if (!operand.includes(docVal)) {
            return false;
          }
          break;
        case 'not_in':
          if (Array.isArray(operand)) {
            if (Array.isArray(docVal)) {
              if (docVal.some((v) => operand.includes(v))) return false;
            } else if (operand.includes(docVal)) {
              return false;
            }
          }
          break;
        case 'gt': case 'greater_than': if (!(docVal > operand)) return false; break;
        case 'gte': case 'greater_than_equal': case 'greater_than_or_equal': if (!(docVal >= operand)) return false; break;
        case 'lt': case 'less_than': if (!(docVal < operand)) return false; break;
        case 'lte': case 'less_than_equal': case 'less_than_or_equal': if (!(docVal <= operand)) return false; break;
        case 'contains':
          if (Array.isArray(docVal)) {
            const needle = typeof operand === "string" ? operand.replaceAll('"', '') : operand;
            if (!docVal.some((value) => String(value).toLowerCase().includes(String(needle).toLowerCase()))) return false;
            break;
          }
          if (typeof docVal !== 'string' || !docVal.toLowerCase().includes(String(operand).toLowerCase())) return false;
          break;
        case 'not_contains':
          if (Array.isArray(docVal)) {
            const needle = String(operand).toLowerCase();
            if (docVal.some((value) => String(value).toLowerCase().includes(needle))) return false;
            break;
          }
          if (typeof docVal === 'string' && docVal.toLowerCase().includes(String(operand).toLowerCase())) return false;
          break;
        case 'starts_with': if (typeof docVal !== 'string' || !docVal.startsWith(operand)) return false; break;
        case 'exists':      if (operand ? docVal == null : docVal != null) return false; break;
      }
      }
    }
    return true;
  }

  async find(args: { collection: string; where?: any; limit?: number; page?: number; sort?: string }): Promise<PaginatedResult> {
    const col = this.getCollection(args.collection);
    const all = Object.values(col).filter((doc) => this.matchesWhere(doc, args.where));
    const limit = args.limit ?? 10;
    const page = args.page ?? 1;
    const offset = (page - 1) * limit;
    const docs = all.slice(offset, offset + limit);
    const totalPages = Math.ceil(all.length / limit);
    return {
      docs,
      total: all.length,
      limit,
      page,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    };
  }

  async findOne(params: { collection: string; id?: string; where?: any }) {
    const col = this.getCollection(params.collection);
    if (params.id) {
      return col[params.id] ?? null;
    }
    if (params.where) {
      for (const doc of Object.values(col)) {
        if (this.matchesWhere(doc, params.where)) {
          return doc;
        }
      }
    }
    return null;
  }

  async create(params: { collection: string; data: any }) {
    const col = this.getCollection(params.collection);
    const id = params.data.id ?? Math.random().toString(36).substring(7);
    // Like every real adapter, refuse a second document with the same id. Features that claim an id (task
    // locks, endpoint deliveries) rely on only one creator winning.
    if (col[id]) throw new DuplicateKeyError(`A document with id "${id}" already exists.`, { field: "id", value: String(id) });
    const doc = { id, ...params.data };
    col[id] = doc;
    return doc;
  }

  async update(params: { collection: string; id?: string; where?: any; data: any }) {
    const col = this.getCollection(params.collection);
    const candidates = params.id !== undefined ? [col[params.id]].filter(Boolean) : Object.values(col);
    const matches = candidates.filter((doc: any) => !params.where || this.matchesWhere(doc, params.where));
    const target: any = matches[0];
    if (!target) {
      if (params.id !== undefined && !params.where) {
        const created = { ...params.data, id: params.id };
        col[params.id] = created;
        return created;
      }
      return { id: params.id, ...params.data, affectedRows: 0 };
    }
    const data: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(params.data)) {
      data[key] =
        val && typeof val === 'object' && ('increment' in (val as object) || 'decrement' in (val as object))
          ? Number(target[key] ?? 0) + Number((val as any).increment ?? 0) - Number((val as any).decrement ?? 0)
          : val;
    }
    const updated = { ...target, ...data, id: target.id, affectedRows: undefined };
    delete (updated as any).affectedRows;
    col[target.id] = updated;
    return { ...updated, affectedRows: 1 };
  }

  async delete(params: { collection: string; id: string }) {
    const col = this.getCollection(params.collection);
    delete col[params.id];
  }

  async getGlobal(params: { slug: string }) {
    return this.store[`__global_${params.slug}`]?.['__data'] ?? {};
  }

  async updateGlobal(params: { slug: string; data: any }) {
    if (!this.store[`__global_${params.slug}`]) this.store[`__global_${params.slug}`] = {};
    this.store[`__global_${params.slug}`]['__data'] = params.data;
    return params.data;
  }

  async aggregate(args: { collection: string; aggregates: Record<string, any> }) {
    const col = this.getCollection(args.collection);
    const allDocs = Object.values(col);
    const result: Record<string, number | null> = {};

    for (const [name, op] of Object.entries(args.aggregates)) {
      const filtered = op.where
        ? allDocs.filter((doc) => this.matchesWhere(doc, op.where))
        : allDocs;

      if ("count" in op) {
        result[name] = filtered.length;
        continue;
      }

      const field = op.sum || op.avg || op.min || op.max;
      const values: number[] = [];

      for (const doc of filtered) {
        const raw = this.getValue(doc, field);
        if (raw === null || raw === undefined) continue;
        if (typeof raw === "number" && !isNaN(raw)) {
          values.push(raw);
        } else if (
          op.cast === "number" ||
          op.cast === "integer" ||
          op.cast === "float"
        ) {
          const num = Number(raw);
          if (!isNaN(num) && typeof raw !== "boolean") {
            values.push(num);
          }
        }
      }

      if (values.length === 0) {
        result[name] = null;
        continue;
      }

      if (op.sum) {
        result[name] = values.reduce((acc, v) => acc + v, 0);
      } else if (op.avg) {
        result[name] = values.reduce((acc, v) => acc + v, 0) / values.length;
      } else if (op.min) {
        result[name] = Math.min(...values);
      } else if (op.max) {
        result[name] = Math.max(...values);
      } else {
        result[name] = filtered.length;
      }
    }

    return result;
  }

  /**
   * In-memory transaction: just runs the callback with `this` as the adapter.
   * The in-memory store is synchronous so there is nothing to roll back, but
   * this satisfies the DatabaseAdapter interface so workflow tests can run.
   */
  async transaction<T>(fn: (txAdapter: DatabaseAdapter) => Promise<T>): Promise<T> {
    return fn(this);
  }
}


/** Legacy mock kept for backward compat with existing tests. */
