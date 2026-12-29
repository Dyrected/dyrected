import {
  DatabaseAdapter,
  PaginatedResult,
  parseSort,
  parseSqlWhere, getListFields, assertFieldName,
  DuplicateKeyError,
  resolveIndexName,
  coerceTypedWhere,
  normalizeGroupKey,
  generateDocumentId,
} from "@dyrected/core";
import postgres from "postgres";

function handlePgError(err: any): never {
  if (err && err.code === "23505") {
    const match = err.detail?.match(/Key \((.*)\)=\((.*)\) already exists/);
    const field = match ? match[1] : undefined;
    const value = match ? match[2] : undefined;
    throw new DuplicateKeyError(err.detail || err.message, { field, value });
  }
  throw err;
}

function positiveInteger(value: unknown, fallback: number): number {
  const number = Math.floor(Number(value));
  return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}

function isNumericOp(val: any): val is { increment?: number; decrement?: number } {
  return (
    val !== null &&
    typeof val === "object" &&
    !Array.isArray(val) &&
    ("increment" in val || "decrement" in val)
  );
}

export interface PostgresAdapterConfig {
  url: string;
}

type SharedPostgresClient = {
  sql?: postgres.Sql;
  initPromise?: Promise<postgres.Sql>;
};

const POSTGRES_CLIENT_CACHE_KEY = "__dyrectedPostgresClientCache";

function getSharedPostgresClientCache(): Map<string, SharedPostgresClient> {
  const globalScope = globalThis as typeof globalThis & {
    [POSTGRES_CLIENT_CACHE_KEY]?: Map<string, SharedPostgresClient>;
  };

  if (!globalScope[POSTGRES_CLIENT_CACHE_KEY]) {
    globalScope[POSTGRES_CLIENT_CACHE_KEY] = new Map();
  }

  return globalScope[POSTGRES_CLIENT_CACHE_KEY];
}

function escapePgIdentifier(identifier: string) {
  return `"${identifier.replace(/"/g, '""')}"`;
}

/**
 * Reads a field out of the JSON `data` column with the SQL type its schema declares.
 * `->>` always yields text, so number and money fields would otherwise sort and compare as
 * strings ("50" before "20" before "5", and `5 > 10`). Values that are not valid numbers become NULL.
 */
function pgJsonFieldExpr(field: string, type: string | undefined) {
  const escaped = field.replace(/'/g, "''");
  const text = `data->>'${escaped}'`;
  if (type === "url") {
    return `COALESCE(data->'${escaped}'->>'url', ${text})`;
  }
  if (type === "number") {
    return `CASE WHEN (${text}) ~ '^-?[0-9]+(\\.[0-9]+)?([eE][+-]?[0-9]+)?$' THEN (${text})::NUMERIC ELSE NULL END`;
  }
  if (type === "money") {
    return `CASE WHEN (${text}) ~ '^-?[0-9]+$' THEN (${text})::BIGINT ELSE NULL END`;
  }
  return text;
}

function normalizePgSort(
  sort: string | undefined,
  existingCols: string[],
  fields: Array<{ name: string; type?: string }> = [],
) {
  return parseSort(sort)
    .map(({ field, direction }) => {
      if (field === "createdAt" || field === "created_at")
        return `"created_at" ${direction}`;
      if (field === "updatedAt" || field === "updated_at")
        return `"updated_at" ${direction}`;
      if (existingCols.includes(field) && !["id", "data"].includes(field)) {
        return `${escapePgIdentifier(field)} ${direction}`;
      }

      const type = fields.find((f) => f.name === field)?.type;
      return `${pgJsonFieldExpr(field, type)} ${direction}`;
    })
    .join(", ");
}

export class PostgresAdapter implements DatabaseAdapter {
  private sql!: postgres.Sql;
  private config: PostgresAdapterConfig;
  private initPromise: Promise<void> | null = null;
  private inTransaction = false;

  constructor(config: PostgresAdapterConfig) {
    this.config = config;
  }

  private async ensureInitialized() {
    if (!this.initPromise) {
      this.initPromise = this.initialize();
    }
    await this.initPromise;
  }

  private async initialize() {
    const cache = getSharedPostgresClientCache();
    const cached = cache.get(this.config.url);

    if (cached?.sql) {
      this.sql = cached.sql;
      return;
    }

    if (cached?.initPromise) {
      this.sql = await cached.initPromise;
      return;
    }

    const initPromise = (async () => {
    let dbName = "";
    let defaultUrl = "";
    try {
      const parsed = new URL(this.config.url);
      dbName = parsed.pathname.replace(/^\//, "");
      parsed.pathname = "/postgres";
      defaultUrl = parsed.toString();
    } catch (err) {
      // url might not be a valid URL string or parsed pathname is empty
    }

    if (dbName && defaultUrl) {
      try {
        const tempSql = postgres(defaultUrl, { max: 1 });
        const exists = await tempSql`
          SELECT 1 FROM pg_database WHERE datname = ${dbName}
        `;
        if (exists.length === 0) {
          await tempSql.unsafe(
            `CREATE DATABASE "${dbName.replace(/"/g, '""')}"`,
          );
          console.log(
            `[dyrected/db-postgres] Database "${dbName}" checked/created successfully`,
          );
        }
        await tempSql.end();
      } catch (err: any) {
        console.warn(
          `[dyrected/db-postgres] Auto-creation of database "${dbName}" skipped/failed:\n` +
            `  Error: ${err.message}\n` +
            `  Please ensure the database exists or your credentials have CREATEDB privileges.`,
        );
      }
    }

      const sql = postgres(this.config.url);
      await this.initInternalTables(sql);
      return sql;
    })();

    cache.set(this.config.url, { initPromise });

    try {
      this.sql = await initPromise;
      cache.set(this.config.url, { sql: this.sql });
    } catch (error) {
      cache.delete(this.config.url);
      throw error;
    }
  }

  private async initInternalTables(sql: postgres.Sql) {
    const relation = await sql<{ table_name: string | null }[]>`
      SELECT to_regclass('dyrected_internal') AS table_name
    `;

    if (relation[0]?.table_name) {
      return;
    }

    try {
      await sql`
        CREATE TABLE dyrected_internal (
          key TEXT PRIMARY KEY,
          value JSONB
        )
      `;
    } catch (error: any) {
      if (error?.code !== "42P07") {
        throw error;
      }
    }
  }

  private getTableIdentifier(slug: string) {
    if (slug.includes(".")) {
      // If it's already qualified (contains a dot), trust the caller has formatted it correctly
      // e.g. "ws_123"."collection_posts"
      return this.sql.unsafe(slug);
    }
    return this.sql(`collection_${slug}`);
  }

  private getPhysicalTableName(slug: string) {
    if (slug.includes(".")) {
      const parts = slug.split(".");
      return parts[parts.length - 1].replace(/"/g, "");
    }

    return `collection_${slug}`;
  }

  private knownTables: Set<string> = new Set<string>();
  private tableColumnsCache: Map<string, string[]> = new Map<string, string[]>();
  private collectionConfigs = new Map<string, any>();

  private getKnownTables(): Set<string> {
    if (!this.knownTables) {
      this.knownTables = new Set<string>();
    }
    return this.knownTables;
  }

  private getColumnsCache(): Map<string, string[]> {
    if (!this.tableColumnsCache) {
      this.tableColumnsCache = new Map<string, string[]>();
    }
    return this.tableColumnsCache;
  }

  private async getTableColumns(tableNameOnly: string): Promise<string[]> {
    const cache = this.getColumnsCache();
    const cached = cache.get(tableNameOnly);
    if (cached) return cached;

    const cols = await this.sql`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = ${tableNameOnly}
    `;
    const existingCols = cols.map((c) => c.column_name);
    cache.set(tableNameOnly, existingCols);
    return existingCols;
  }

  private async ensureTable(slug: string, fields: any[] = [], indexes: any[] = []) {
    await this.ensureInitialized();
    const tableNameOnly = this.getPhysicalTableName(slug);
    const knownTables = this.getKnownTables();
    const targetTable = slug.includes(".")
      ? slug
      : `"${`collection_${slug}`.replace(/"/g, '""')}"`;

    if (!knownTables.has(tableNameOnly)) {
      const relation = await this.sql<{ table_name: string | null }[]>`
        SELECT to_regclass(${tableNameOnly}) AS table_name
      `;

      if (!relation[0]?.table_name) {
        const table = this.getTableIdentifier(slug);
        await this.sql`
          CREATE TABLE IF NOT EXISTS ${table} (
            id TEXT PRIMARY KEY,
            data JSONB,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
          )
        `;
      }
      // AI conversations are looked up by owner and by thread. Index the same expressions the queries use.
      // Matched on the end of the name, because hosts qualify it with a schema and a project prefix.
      const lookup = tableNameOnly.endsWith("_dyrected_ai_threads")
        ? { suffix: "owner", columns: "(data->>'projectId'), (data->>'userId')" }
        : tableNameOnly.endsWith("_dyrected_ai_messages")
          ? { suffix: "thread", columns: "(data->>'threadId'), created_at" }
          : undefined;
      if (lookup) {
        const name = resolveIndexName("idx", tableNameOnly, [lookup.suffix]);
        try {
          await this.sql.unsafe(`CREATE INDEX IF NOT EXISTS "${name}" ON ${targetTable} (${lookup.columns})`);
        } catch (error) {
          // A missing index only slows history down. A database user that may not change the schema, or two
          // instances creating it at once, must not break the chat.
          console.warn(`[dyrected/db-postgres] Could not create index ${name}:`, error instanceof Error ? error.message : error);
        }
      }
      knownTables.add(tableNameOnly);
    }

    // Handle Promoted and Indexed Fields
    const existingCols = await this.getTableColumns(tableNameOnly);

    const indexedFields = new Set<string>();
    if (Array.isArray(indexes)) {
      for (const idx of indexes) {
        if (Array.isArray(idx.fields)) {
          for (const f of idx.fields) indexedFields.add(f);
        }
      }
    }

    for (const field of fields) {
      if (field.promoted || field.unique || indexedFields.has(field.name)) {
        let sqlType = "TEXT";
        if (field.type === "number") sqlType = "NUMERIC";
        if (field.type === "money") sqlType = "BIGINT";
        if (field.type === "boolean") sqlType = "BOOLEAN";
        if (field.type === "date" || field.type === "datetime") sqlType = "TIMESTAMPTZ";
        if (field.type === "json") sqlType = "JSONB";

        if (!existingCols.includes(field.name)) {
          console.log(
            `[dyrected/postgres] Promoting field "${field.name}" to column in ${slug}`,
          );
          await this.sql.unsafe(
            `ALTER TABLE ${targetTable} ADD COLUMN "${field.name.replace(/"/g, '""')}" ${sqlType}`,
          );
          existingCols.push(field.name);
        }

        // Backfill existing rows where the promoted column is NULL but JSON data contains the field
        const escapedField = field.name.replace(/"/g, '""');
        const escapedFieldStr = field.name.replace(/'/g, "''");
        let castExpr = `(data->>'${escapedFieldStr}')`;
        if (field.type === "number") {
          castExpr = `CASE WHEN (data->>'${escapedFieldStr}') ~ '^-?[0-9]+(\\.[0-9]+)?([eE][+-]?[0-9]+)?$' THEN (data->>'${escapedFieldStr}')::NUMERIC ELSE NULL END`;
        } else if (field.type === "money") {
          castExpr = `CASE WHEN (data->>'${escapedFieldStr}') ~ '^-?[0-9]+$' THEN (data->>'${escapedFieldStr}')::BIGINT ELSE NULL END`;
        } else if (field.type === "boolean") {
          castExpr = `(data->>'${escapedFieldStr}')::BOOLEAN`;
        } else if (field.type === "date" || field.type === "datetime") {
          castExpr = `(data->>'${escapedFieldStr}')::TIMESTAMPTZ`;
        } else if (field.type === "json") {
          castExpr = `(data->'${escapedFieldStr}')`;
        }

        try {
          await this.sql.unsafe(
            `UPDATE ${targetTable} SET "${escapedField}" = ${castExpr} WHERE "${escapedField}" IS NULL AND data ? '${escapedFieldStr}'`,
          );
        } catch {
          // Ignore backfill errors
        }
      }
    }

    // Ensure indexes exist
    // 1. Single-field unique constraints
    for (const field of fields) {
      if (field.unique) {
        const idxName = resolveIndexName("uniq", tableNameOnly, [field.name]);
        await this.sql.unsafe(
          `CREATE UNIQUE INDEX IF NOT EXISTS "${idxName}" ON ${targetTable} ("${field.name.replace(/"/g, '""')}")`
        );
      }
    }

    // 2. Collection composite/custom indexes
    if (Array.isArray(indexes)) {
      for (const idx of indexes) {
        if (!Array.isArray(idx.fields) || idx.fields.length === 0) continue;
        const isUnique = Boolean(idx.unique);
        const idxName = idx.name || resolveIndexName(isUnique ? "uniq" : "idx", tableNameOnly, idx.fields);
        const uniqueKeyword = isUnique ? "UNIQUE " : "";
        const colList = idx.fields.map((f: string) => `"${f.replace(/"/g, '""')}"`).join(", ");
        await this.sql.unsafe(
          `CREATE ${uniqueKeyword}INDEX IF NOT EXISTS "${idxName}" ON ${targetTable} (${colList})`
        );
      }
    }
  }

  private formatDoc(row: any, existingCols: string[], collection?: string): { id: string; [key: string]: any } {
    let rowData = row.data;
    if (Array.isArray(rowData)) {
      rowData = rowData.reduce((acc: Record<string, any>, item: any) => {
        if (typeof item === "object" && item !== null && !Array.isArray(item)) {
          return { ...acc, ...item };
        }
        if (typeof item === "string") {
          try {
            const parsed = JSON.parse(item);
            if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
              return { ...acc, ...parsed };
            }
          } catch {
            // Ignore non-json strings
          }
        }
        return acc;
      }, {});
    }
    const doc: { id: string; [key: string]: any } = { id: row.id, ...(rowData || {}) };
    // BIGINT (money, exposed as an integer) and NUMERIC (number) come back from the
    // driver as strings, and TIMESTAMPTZ as a Date (exposed as an ISO string, like the
    // other adapters).
    const moneyFields = new Set<string>(
      ((collection && this.collectionConfigs.get(collection)?.fields) ?? [])
        .filter((f: any) => f.type === "money" || f.type === "number")
        .map((f: any) => f.name),
    );
    for (const col of existingCols) {
      if (["id", "data", "created_at", "updated_at"].includes(col)) continue;
      if (row[col] !== undefined && row[col] !== null) {
        doc[col] = moneyFields.has(col) ? Number(row[col]) : row[col] instanceof Date ? row[col].toISOString() : row[col];
      }
    }
    if (row.created_at !== undefined && row.created_at !== null && doc.createdAt === undefined) {
      doc.createdAt = row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at;
    }
    if (row.updated_at !== undefined && row.updated_at !== null && doc.updatedAt === undefined) {
      doc.updatedAt = row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at;
    }
    return doc;
  }

  async find(args: {
    collection: string;
    where?: any;
    limit?: number;
    page?: number;
    sort?: string;
    fields?: any[];
    lock?: "for-update";
  }): Promise<PaginatedResult> {
    await this.ensureInitialized();
    await this.ensureTable(args.collection);
    const tableSlug = args.collection;
    const tableNameOnly = this.getPhysicalTableName(tableSlug);
    const tableName = tableSlug.includes(".")
      ? tableSlug
      : `"${tableSlug.startsWith("collection_") ? tableSlug : `collection_${tableSlug}`}"`;
    // Written into the SQL text, so they must be numbers.
    const limit = positiveInteger(args.limit, 10);
    const page = positiveInteger(args.page, 1);
    const offset = (page - 1) * limit;

    // Inspect columns for promoted fields
    const existingCols = await this.getTableColumns(tableNameOnly);

    // Build parameterized WHERE using the shared DSL translator (Postgres JSON path)
    let whereSql = "";
    let params: any[] = [];
    if (args.where && Object.keys(args.where).length > 0) {
      const parsed = parseSqlWhere(
        this.coerceWhereValues(args.collection, args.where),
        (field: string) => {
          if (field === "id") return '"id"';
          if (field === "createdAt") return '"created_at"';
          if (field === "updatedAt") return '"updated_at"';
          if (existingCols.includes(field) && !["id", "data"].includes(field)) {
            return `"${field}"`;
          }
          return pgJsonFieldExpr(field, this.fieldType(args.collection, field));
        },
        "pg",
        "ILIKE",
        this.sqlWhereOptions(args.collection),
      );
      whereSql = `WHERE ${parsed.sql}`;
      params = parsed.params;
    }

    // Fetch total count with same filter
    const countQuery = `SELECT count(*) as total FROM ${tableName} ${whereSql}`;
    const countRes = await this.sql.unsafe(countQuery, params);
    const total = parseInt(countRes[0].total);

    const sort = normalizePgSort(
      args.sort,
      existingCols,
      this.collectionConfigs.get(args.collection)?.fields,
    );
    const lockSql = (this.inTransaction || args.lock === "for-update") ? " FOR UPDATE" : "";

    const rowsQuery = `
      SELECT * FROM ${tableName}
      ${whereSql}
      ORDER BY ${sort}
      LIMIT ${limit} OFFSET ${offset}${lockSql}
    `;
    const rows = await this.sql.unsafe(rowsQuery, params);

    const totalPages = Math.ceil(total / limit);
    return {
      docs: rows.map((r) => this.formatDoc(r, existingCols, args.collection)),
      total,
      limit,
      page,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    };
  }

  async findOne(params: { collection: string; id?: string; where?: Record<string, unknown>; lock?: "for-update" }) {
    if (params.id === undefined && params.where) {
      const found = await this.find({ collection: params.collection, where: params.where, limit: 1, lock: params.lock });
      return (found.docs[0] as { id: string; [key: string]: any } | undefined) ?? null;
    }
    if (params.id === undefined) throw new Error("findOne requires either id or where");
    await this.ensureInitialized();
    await this.ensureTable(params.collection);
    const table = this.getTableIdentifier(params.collection);
    const tableNameOnly = this.getPhysicalTableName(params.collection);
    const existingCols = await this.getTableColumns(tableNameOnly);
    const lock = (this.inTransaction || params.lock === "for-update");
    const rows = lock
      ? await this
          .sql`SELECT * FROM ${table} WHERE id = ${params.id} FOR UPDATE`
      : await this.sql`SELECT * FROM ${table} WHERE id = ${params.id}`;
    const row = rows[0];
    if (!row) return null;
    return this.formatDoc(row, existingCols, params.collection);
  }

  async create(params: { collection: string; data: any }) {
    await this.ensureInitialized();
    await this.ensureTable(params.collection);
    const table = this.getTableIdentifier(params.collection);
    const tableNameOnly = this.getPhysicalTableName(params.collection);

    // Inspect columns for promoted fields
    const existingCols = await this.getTableColumns(tableNameOnly);

    const colConfig = this.collectionConfigs.get(params.collection);
    const id = params.data.id || generateDocumentId(colConfig || params.collection);
    const data = { ...params.data };
    delete data.id;

    // Extract promoted fields
    const promotedValues: Record<string, any> = {};
    if (existingCols.includes("created_at") && data.createdAt !== undefined) {
      promotedValues.created_at = new Date(data.createdAt);
    }
    if (existingCols.includes("updated_at") && data.updatedAt !== undefined) {
      promotedValues.updated_at = new Date(data.updatedAt);
    }
    for (const col of existingCols) {
      if (["id", "data", "created_at", "updated_at"].includes(col)) continue;
      if (data[col] !== undefined) {
        promotedValues[col] = data[col];
      }
    }

    try {
      if (Object.keys(promotedValues).length > 0) {
        const allData = { id, data, ...promotedValues };
        await this.sql`INSERT INTO ${table} ${this.sql(allData)}`;
      } else {
        await this.sql`INSERT INTO ${table} (id, data) VALUES (${id}, ${data})`;
      }
      // `created_at` and `updated_at` are storage columns; `data` already has `createdAt` and `updatedAt`.
      const { created_at: _createdAt, updated_at: _updatedAt, ...promoted } = promotedValues;
      return { id, ...data, ...promoted };
    } catch (err: any) {
      handlePgError(err);
    }
  }

  async update(params: { collection: string; id?: string; where?: any; data: any }): Promise<any> {
    await this.ensureInitialized();
    await this.ensureTable(params.collection);
    const tableSlug = params.collection;
    const tableNameOnly = this.getPhysicalTableName(tableSlug);
    const targetTable = tableSlug.includes(".")
      ? tableSlug
      : `"${tableSlug.startsWith("collection_") ? tableSlug : `collection_${tableSlug}`}"`;

    // Inspect columns for promoted fields
    const existingCols = await this.getTableColumns(tableNameOnly);

    // Build WHERE clause
    let whereSql = "";
    let whereParams: any[] = [];
    if (params.id) {
      whereSql = `WHERE id = $1`;
      whereParams = [params.id];
      if (params.where && Object.keys(params.where).length > 0) {
        const parsed = parseSqlWhere(
          this.coerceWhereValues(params.collection, params.where),
          (field: string) => {
            if (field === "id") return '"id"';
            if (field === "createdAt") return '"created_at"';
            if (field === "updatedAt") return '"updated_at"';
            if (existingCols.includes(field) && !["id", "data"].includes(field)) {
              return `"${field}"`;
            }
            return pgJsonFieldExpr(field, this.fieldType(params.collection, field));
          },
          "pg",
          "ILIKE",
          this.sqlWhereOptions(params.collection),
        );
        // `$1` is already the id, so shift the parsed placeholders past it.
        const shifted = parsed.sql.replace(/\$(\d+)/g, (_, n) => `$${Number(n) + whereParams.length}`);
        whereSql += ` AND (${shifted})`;
        whereParams.push(...parsed.params);
      }
    } else if (params.where && Object.keys(params.where).length > 0) {
      const parsed = parseSqlWhere(
        this.coerceWhereValues(params.collection, params.where),
        (field: string) => {
          if (field === "id") return '"id"';
          if (field === "createdAt") return '"created_at"';
          if (field === "updatedAt") return '"updated_at"';
          if (existingCols.includes(field) && !["id", "data"].includes(field)) {
            return `"${field}"`;
          }
          return pgJsonFieldExpr(field, this.fieldType(params.collection, field));
        },
        "pg",
        "ILIKE",
        this.sqlWhereOptions(params.collection),
      );
      whereSql = `WHERE ${parsed.sql}`;
      whereParams = parsed.params;
    } else {
      throw new Error("update requires either id or where clause");
    }

    const setClauses: string[] = [];
    const setParams: any[] = [];
    const jsonPatch: Record<string, any> = {};
    // Postgres rejects two assignments to `data` in one UPDATE, so numeric operators and the
    // JSON merge are composed into a single expression, applied in order.
    let dataExpr = `(CASE WHEN jsonb_typeof(COALESCE(data, '{}'::jsonb)) = 'object' THEN COALESCE(data, '{}'::jsonb) ELSE '{}'::jsonb END)`;
    let dataTouched = false;

    for (const [key, val] of Object.entries(params.data)) {
      if (["id", "createdAt", "updatedAt"].includes(key)) continue;

      const isPromoted = existingCols.includes(key) && !["id", "data", "created_at", "updated_at"].includes(key);

      if (isNumericOp(val)) {
        // The only keys written into the SQL: the others travel in the parameterised JSON patch.
        assertFieldName(key);
        const delta = Number((val.increment ?? 0) - (val.decrement ?? 0));
        setParams.push(delta);
        const pIndex = setParams.length;
        if (isPromoted) {
          const escapedCol = `"${key.replace(/"/g, '""')}"`;
          setClauses.push(`${escapedCol} = COALESCE(${escapedCol}, 0) + $${pIndex}`);
          dataExpr = `jsonb_set(${dataExpr}, '{${key}}', to_jsonb(COALESCE(${escapedCol}, 0) + $${pIndex}))`;
        } else {
          dataExpr = `jsonb_set(${dataExpr}, '{${key}}', to_jsonb(COALESCE((data->>'${key}')::numeric, 0) + $${pIndex}))`;
        }
        dataTouched = true;
      } else {
        if (isPromoted) {
          const escapedCol = `"${key.replace(/"/g, '""')}"`;
          setParams.push(typeof val === "object" && val !== null ? this.sql.json(val as any) : val);
          const pIndex = setParams.length;
          setClauses.push(`${escapedCol} = $${pIndex}`);
        }
        jsonPatch[key] = val;
      }
    }

    setClauses.push("updated_at = CURRENT_TIMESTAMP");

    if (Object.keys(jsonPatch).length > 0) {
      setParams.push(this.sql.json(jsonPatch));
      dataExpr = `${dataExpr} || $${setParams.length}::jsonb`;
      dataTouched = true;
    }
    if (dataTouched) setClauses.push(`data = ${dataExpr}`);

    // Remap WHERE parameter indices since setParams are first
    const paramOffset = setParams.length;
    const adjustedWhereSql = whereSql.replace(/\$(\d+)/g, (_, n) => `$${Number(n) + paramOffset}`);

    const updateSql = `UPDATE ${targetTable} SET ${setClauses.join(", ")} ${adjustedWhereSql}`;
    try {
      const res = await this.sql.unsafe(updateSql, [...setParams, ...whereParams]);
      const count = res?.count ?? 0;

      let targetId = params.id;
      if (!targetId && params.where) {
        const found = await this.find({ collection: params.collection, where: params.where, limit: 1 });
        targetId = found.docs[0]?.id;
      }

      if (targetId) {
        const doc = await this.findOne({ collection: params.collection, id: targetId });
        if (doc) {
          (doc as any).affectedRows = count;
          return doc;
        }
      }

      return { id: targetId, ...params.data, affectedRows: count };
    } catch (err: any) {
      handlePgError(err);
    }
  }

  /** The declared type of a field, which decides how JSON-stored values are cast in SQL. */
  private fieldType(collection: string, field: string): string | undefined {
    return (this.collectionConfigs.get(collection)?.fields ?? []).find((f: any) => f.name === field)?.type;
  }

  /** Applies {@link coerceTypedWhere} using the collection's declared field types. */
  private coerceWhereValues(collection: string, where: any): any {
    return coerceTypedWhere(where, this.collectionConfigs.get(collection)?.fields);
  }

  private sqlWhereOptions(collection: string) {
    return {
      dialect: "postgres" as const,
      listFields: getListFields(this.collectionConfigs.get(collection)?.fields),
      getJsonRawField: (field: string) => `data->'${field.replace(/'/g, "''")}'`,
    };
  }

  async sync(collections: any[]) {
    for (const col of collections) {
      this.collectionConfigs.set(col.slug, col);
      await this.ensureTable(col.slug, col.fields, col.indexes);
    }
  }

  async delete(params: { collection: string; id: string }) {
    await this.ensureInitialized();
    await this.ensureTable(params.collection);
    const table = this.getTableIdentifier(params.collection);
    await this.sql`DELETE FROM ${table} WHERE id = ${params.id}`;
  }

  async getGlobal(params: { slug: string }) {
    await this.ensureInitialized();
    const rows = await this
      .sql`SELECT value FROM dyrected_internal WHERE key = ${`global_${params.slug}`}`;
    const row = rows[0];
    if (!row) return {};
    return row.value;
  }

  async updateGlobal(params: { slug: string; data: any }) {
    await this.ensureInitialized();
    await this.sql`
      INSERT INTO dyrected_internal (key, value) 
      VALUES (${`global_${params.slug}`}, ${params.data})
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
    `;
    return params.data;
  }

  async execute(query: string, params?: any[]) {
    await this.ensureInitialized();
    if (params && params.length > 0) {
      return this.sql.unsafe(query, params);
    }
    return this.sql.unsafe(query);
  }

  async transaction<T>(
    callback: (db: DatabaseAdapter) => Promise<T>,
  ): Promise<T> {
    await this.ensureInitialized();
    return await (this.sql.begin(async (sql) => {
      const scoped = Object.create(this) as PostgresAdapter;
      scoped.sql = sql as unknown as postgres.Sql;
      scoped.initPromise = Promise.resolve();
      scoped.inTransaction = true;
      return callback(scoped);
    }) as unknown as Promise<T>);
  }

  async ping() {
    await this.ensureInitialized();
    try {
      await this.sql`SELECT 1`;
      return true;
    } catch (error) {
      console.error(
        "[dyrected-db-postgres] Database connectivity check failed:",
        error,
      );
      return false;
    }
  }

  async aggregate(args: {
    collection: string;
    aggregates: Record<string, any>;
    groupBy?: string;
  }): Promise<Record<string, any>> {
    if (Object.keys(args.aggregates).length === 0) {
      return {};
    }

    await this.ensureInitialized();
    await this.ensureTable(args.collection);

    const tableNameOnly = this.getPhysicalTableName(args.collection);
    const tableName = args.collection.includes(".")
      ? args.collection
      : `"${args.collection.startsWith("collection_") ? args.collection : `collection_${args.collection}`}"`;

    // Inspect columns so we can resolve promoted fields vs JSON paths.
    const existingCols = await this.getTableColumns(tableNameOnly);

    const toFieldExpr = (field: string) => {
      if (field === "createdAt") return '"created_at"';
      if (field === "updatedAt") return '"updated_at"';
      if (existingCols.includes(field) && !["id", "data"].includes(field)) {
        return `"${field}"`;
      }
      return `data->>'${assertFieldName(field).replace(/'/g, "''")}'`;
    };

    /**
     * Wraps a field expression with a safe numeric cast.
     * Invalid non-numeric strings become NULL, which sum/avg/min/max skip.
     */
    const toCastExpr = (rawField: string, cast: string | undefined): string => {
      const base = toFieldExpr(rawField);
      if (cast === "string") return base;
      if (cast === "boolean") {
        return `CASE WHEN (${base})::text IN ('true', 't', '1', 'yes') THEN true WHEN (${base})::text IN ('false', 'f', '0', 'no') THEN false ELSE NULL END`;
      }
      if (cast === "date") {
        return `CASE WHEN (${base})::text ~ '^\\d{4}-\\d{2}-\\d{2}' THEN (${base})::timestamptz ELSE NULL END`;
      }
      // By default for numeric operations (or number / integer / float), safe numeric cast is required.
      // We cast base to text before regex check so it works on both json text extraction and promoted numeric columns.
      const pgType = cast === "integer" ? "bigint" : "double precision";
      return `CASE WHEN (${base})::text ~ '^-?[0-9]+(\\.[0-9]+)?([eE][+-]?[0-9]+)?$' THEN (${base})::${pgType} ELSE NULL END`;
    };

    // Build SELECT expressions and accumulate all params.
    // Each WHERE block's $N params are re-indexed relative to the running offset.
    const selectParts: string[] = [];
    const allParams: any[] = [];
    const isDistinctMap: Record<string, boolean> = {};

    for (const [name, op] of Object.entries(args.aggregates)) {
      let filterClause = "";
      if (op.where && Object.keys(op.where).length > 0) {
        const parsed = parseSqlWhere(this.coerceWhereValues(args.collection, op.where), toFieldExpr, "pg", "ILIKE", this.sqlWhereOptions(args.collection));
        const offset = allParams.length;
        const reindexedSql = parsed.sql.replace(
          /\$(\d+)/g,
          (_, n) => `$${Number(n) + offset}`,
        );
        filterClause = `FILTER (WHERE ${reindexedSql})`;
        allParams.push(...parsed.params);
      }

      let aggExpr: string;
      if ("countDistinct" in op && typeof op.countDistinct === "string") {
        const fieldExpr = toFieldExpr(op.countDistinct);
        aggExpr = `COUNT(DISTINCT ${fieldExpr}) ${filterClause}`;
      } else if ("distinct" in op && typeof op.distinct === "string") {
        isDistinctMap[name] = true;
        const fieldExpr = toFieldExpr(op.distinct);
        aggExpr = `COALESCE(JSON_AGG(DISTINCT ${fieldExpr}) ${filterClause}, '[]'::json)`;
      } else if ("count" in op) {
        aggExpr = `COUNT(*) ${filterClause}`;
      } else if (op.sum) {
        aggExpr = `SUM(${toCastExpr(op.sum, op.cast)}) ${filterClause}`;
      } else if (op.avg) {
        aggExpr = `AVG(${toCastExpr(op.avg, op.cast)}) ${filterClause}`;
      } else if (op.min) {
        aggExpr = `MIN(${toCastExpr(op.min, op.cast)}) ${filterClause}`;
      } else if (op.max) {
        aggExpr = `MAX(${toCastExpr(op.max, op.cast)}) ${filterClause}`;
      } else {
        aggExpr = `COUNT(*) ${filterClause}`;
      }

      selectParts.push(
        `${aggExpr} AS "${name.replace(/"/g, '""')}"`,
      );
    }

    if (args.groupBy) {
      const groupCol = toFieldExpr(args.groupBy);
      const query = `SELECT ${groupCol} AS "__group_key", ${selectParts.join(", ")} FROM ${tableName} GROUP BY ${groupCol}`;
      const rows = await this.sql.unsafe(query, allParams);

      const groups: Record<string, Record<string, any>> = {};
      for (const row of rows) {
        const key = normalizeGroupKey(row.__group_key, (this.collectionConfigs.get(args.collection)?.fields ?? []).find((f: any) => f.name === args.groupBy)?.type);
        const groupResult: Record<string, any> = {};
        for (const name of Object.keys(args.aggregates)) {
          const raw = row[name];
          const op = args.aggregates[name];
          if (isDistinctMap[name]) {
            const rawArr = Array.isArray(raw) ? raw : (typeof raw === "string" ? JSON.parse(raw) : (raw ?? []));
            groupResult[name] = Array.isArray(rawArr) ? rawArr.filter((v: any) => v !== null && v !== undefined) : [];
          } else if (raw instanceof Date) {
            groupResult[name] = raw.toISOString();
          } else if (op?.cast === "date") {
            groupResult[name] = raw === null || raw === undefined ? null : String(raw);
          } else {
            groupResult[name] = raw === null || raw === undefined ? null : (isNaN(Number(raw)) ? raw : Number(raw));
          }
        }
        groups[key] = groupResult;
      }
      return { groups };
    }

    const query = `SELECT ${selectParts.join(", ")} FROM ${tableName}`;
    const rows = await this.sql.unsafe(query, allParams);
    const row = rows[0] ?? {};

    const result: Record<string, any> = {};
    for (const name of Object.keys(args.aggregates)) {
      const raw = row[name];
      const op = args.aggregates[name];
      if (isDistinctMap[name]) {
        const rawArr = Array.isArray(raw) ? raw : (typeof raw === "string" ? JSON.parse(raw) : (raw ?? []));
        result[name] = Array.isArray(rawArr) ? rawArr.filter((v: any) => v !== null && v !== undefined) : [];
      } else if (raw instanceof Date) {
        result[name] = raw.toISOString();
      } else if (op?.cast === "date") {
        result[name] = raw === null || raw === undefined ? null : String(raw);
      } else {
        result[name] = raw === null || raw === undefined ? null : (isNaN(Number(raw)) ? raw : Number(raw));
      }
    }
    return result;
  }

  async disconnect(): Promise<void> {
    const cache = getSharedPostgresClientCache();
    cache.delete(this.config.url);
    this.knownTables?.clear();
    this.tableColumnsCache?.clear();
    if (this.initPromise) {
      try {
        await this.initPromise;
      } catch {
        // Ignore initialization failure during disconnect
      }
    }
    if (this.sql && typeof this.sql.end === "function") {
      await this.sql.end({ timeout: 0 }).catch(() => {});
    }
    this.initPromise = null;
  }
}

export async function closeAllPostgresClients(): Promise<void> {
  const cache = getSharedPostgresClientCache();
  const entries = Array.from(cache.values());
  cache.clear();
  for (const entry of entries) {
    try {
      const client = entry.sql || (await entry.initPromise);
      if (client && typeof client.end === "function") {
        await client.end({ timeout: 0 }).catch(() => {});
      }
    } catch {
      // Ignore errors during client teardown
    }
  }
}

export const postgresAdapter = (config: PostgresAdapterConfig) =>
  new PostgresAdapter(config);
