import { DatabaseAdapter, PaginatedResult, parseSort, parseSqlWhere, getListFields, assertFieldName, DuplicateKeyError, generateDocumentId, resolveIndexName, coerceTypedWhere, normalizeGroupKey } from "@dyrected/core";
import mysql from "mysql2/promise";

function parseMysqlDuplicateKey(message: string): { field?: string; value?: string } {
  const match = message.match(/Duplicate entry '(.*)' for key '(?:[^.]*\.)?(.*)'/);
  if (!match) return {};
  const [, value, keyName] = match;
  let field = keyName;
  if (keyName === "PRIMARY") {
    field = "id";
  } else if (keyName.startsWith("uniq_") || keyName.startsWith("idx_")) {
    const parts = keyName.split("_");
    field = parts[parts.length - 1];
  }
  return { field, value };
}

/**
 * Expression used to compare an unpromoted JSON field in a WHERE clause. JSON booleans unquote to
 * the strings 'true'/'false', which never equal the 1/0 the where translator binds, so they are
 * normalized to 1/0, JSON null becomes SQL NULL (as on Postgres, where `->>` yields NULL), and
 * every other value keeps its unquoted form. Number and money fields are cast so they compare by
 * value instead of as text.
 */
function jsonWhereExpr(field: string, type?: string): string {
  if (type === "number" || type === "money") return mysqlJsonFieldExpr(field, type);
  if (type === "url") {
    const urlPath = `JSON_EXTRACT(data, '$.${field}.url')`;
    const rawPath = `JSON_EXTRACT(data, '$.${field}')`;
    return `IF(JSON_TYPE(${rawPath}) = 'OBJECT', IF(JSON_TYPE(${urlPath}) = 'NULL', NULL, JSON_UNQUOTE(${urlPath})), IF(JSON_TYPE(${rawPath}) = 'NULL', NULL, JSON_UNQUOTE(${rawPath})))`;
  }
  const path = `JSON_EXTRACT(data, '$.${field}')`;
  return `IF(JSON_TYPE(${path}) = 'NULL', NULL, IF(JSON_TYPE(${path}) = 'BOOLEAN', IF(${path} = TRUE, 1, 0), JSON_UNQUOTE(${path})))`;
}

const DATE_TYPES = new Set(["date", "datetime"]);
const ISO_WITH_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;
const MYSQL_DATETIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/;

/**
 * ISO timestamps ("2026-01-01T00:00:00.000Z") are what the API and Admin send, but a DATETIME
 * column rejects them. Bind them in MySQL's own format (UTC); date-only values pass through.
 */
function toDatetimeColumn(value: unknown): unknown {
  if (typeof value !== "string" || !ISO_WITH_TIME.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().replace("T", " ").replace("Z", "");
}

/** The reverse: a DATETIME read back as a Date or "YYYY-MM-DD HH:mm:ss.SSS" becomes an ISO string. */
function fromDatetimeColumn(value: unknown): unknown {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? value : value.toISOString();
  if (typeof value === "string" && MYSQL_DATETIME.test(value)) return `${value.replace(" ", "T")}Z`;
  return value;
}

function isNumericOp(val: any): val is { increment?: number; decrement?: number } {
  return (
    val !== null &&
    typeof val === "object" &&
    !Array.isArray(val) &&
    ("increment" in val || "decrement" in val)
  );
}

export interface MysqlAdapterConfig {
  /** Full MySQL connection URL: mysql://user:pass@host:3306/dbname */
  url?: string;
  /** Alternative: individual connection options */
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  /** Optional pool options passed directly to mysql2 createPool */
  poolOptions?: Record<string, any>;
}

type SharedMysqlClient = {
  pool?: any;
  initPromise?: Promise<any>;
};

const MYSQL_CLIENT_CACHE_KEY = "__dyrectedMysqlClientCache";

function getSharedMysqlClientCache(): Map<string, SharedMysqlClient> {
  const globalScope = globalThis as typeof globalThis & {
    [MYSQL_CLIENT_CACHE_KEY]?: Map<string, SharedMysqlClient>;
  };

  if (!globalScope[MYSQL_CLIENT_CACHE_KEY]) {
    globalScope[MYSQL_CLIENT_CACHE_KEY] = new Map();
  }

  return globalScope[MYSQL_CLIENT_CACHE_KEY];
}

function getMysqlCacheKey(config: MysqlAdapterConfig): string {
  if (config.url) return config.url;
  return `${config.host || "localhost"}:${config.port || 3306}:${config.database || ""}:${config.user || ""}`;
}

function escapeMysqlIdentifier(identifier: string) {
  return `\`${identifier.replace(/`/g, "``")}\``;
}

/**
 * Reads a field out of the JSON `data` column with the SQL type its schema declares.
 * `JSON_UNQUOTE` always yields text, so number and money fields would otherwise order as
 * strings ("50" before "20" before "5"). Values that are not valid numbers become NULL.
 */
function mysqlJsonFieldExpr(field: string, type: string | undefined) {
  const text = `JSON_UNQUOTE(JSON_EXTRACT(data, '$.${field}'))`;
  if (type === "number") {
    return `IF(${text} REGEXP '^-?[0-9]+(\\\\.[0-9]+)?([eE][+-]?[0-9]+)?$', CAST(${text} AS DECIMAL(19,4)), NULL)`;
  }
  if (type === "money") {
    return `IF(${text} REGEXP '^-?[0-9]+$', CAST(${text} AS SIGNED), NULL)`;
  }
  return text;
}

function normalizeMysqlSort(
  sort: string | undefined,
  existingCols: string[],
  fields: Array<{ name: string; type?: string }> = [],
) {
  return parseSort(sort)
    .map(({ field, direction }) => {
      if (field === "createdAt" || field === "created_at") return `\`created_at\` ${direction}`;
      if (field === "updatedAt" || field === "updated_at") return `\`updated_at\` ${direction}`;
      if (existingCols.includes(field) && !["id", "data"].includes(field)) {
        return `${escapeMysqlIdentifier(field)} ${direction}`;
      }

      const type = fields.find((f) => f.name === field)?.type;
      return `${mysqlJsonFieldExpr(field, type)} ${direction}`;
    })
    .join(", ");
}

export class MysqlAdapter implements DatabaseAdapter {
  private pool: any;
  private config: MysqlAdapterConfig;
  private initPromise: Promise<void> | null = null;
  private inTransaction = false;
  private tableLocks = new Map<string, Promise<void>>();
  private ensuredTables = new Set<string>();
  private failedIndexes = new Set<string>();
  private tableColumnsCache = new Map<string, string[]>();
  private collectionConfigs = new Map<string, any>();

  constructor(config: MysqlAdapterConfig) {
    this.config = config;
  }

  private handleConnectionError(err: any): never {
    if (err && (err.code === "EADDRNOTAVAIL" || err.message?.includes("EADDRNOTAVAIL"))) {
      const customMessage = `
[dyrected/db-mysql] ERROR: MySQL connection failed with EADDRNOTAVAIL.
--------------------------------------------------------------------------------
This error often occurs when:
1. 'localhost' is resolved to an IPv6 address (::1) but MySQL is only listening on IPv4 (127.0.0.1).
2. The MySQL server is not running or is bound to a different port.

FIX INSTRUCTIONS:
- Try changing your host configuration in '.env' or config from 'localhost' to '127.0.0.1'.
- Make sure your local MySQL service is active and running on the configured port.
--------------------------------------------------------------------------------
`;
      console.error(customMessage);
      throw new Error(`MySQL Connection Failed: EADDRNOTAVAIL. Hint: Try using '127.0.0.1' instead of 'localhost'. Original: ${err.message}`);
    }
    throw err;
  }

  private async retryOperation<T>(operation: () => Promise<T>, maxRetries = 3, initialDelay = 1000): Promise<T> {
    let lastError: any;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (err: any) {
        lastError = err;
        const isNetworkOrTimeout =
          err.code === "ETIMEDOUT" ||
          err.code === "ECONNREFUSED" ||
          err.code === "PROTOCOL_CONNECTION_LOST" ||
          err.message?.includes("ETIMEDOUT") ||
          err.message?.includes("Connection lost");

        if (attempt < maxRetries && isNetworkOrTimeout) {
          const delay = initialDelay * Math.pow(2, attempt - 1);
          console.warn(`[dyrected/db-mysql] Connection attempt ${attempt} failed (${err.code || err.message}), retrying in ${delay}ms...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
        } else {
          break;
        }
      }
    }
    throw lastError;
  }

  private async ensureInitialized() {
    if (!this.initPromise) {
      this.initPromise = this.initialize();
    }
    await this.initPromise;
  }

  private async initialize() {
    const cache = getSharedMysqlClientCache();
    const cacheKey = getMysqlCacheKey(this.config);
    const cached = cache.get(cacheKey);

    if (cached?.pool) {
      this.pool = cached.pool;
      return;
    }

    if (cached?.initPromise) {
      this.pool = await cached.initPromise;
      return;
    }

    const initPromise = (async () => {
      const config = this.config;
      let dbName = config.database;
      let serverConfig: any = null;

      if (config.url) {
        try {
          const parsed = new URL(config.url);
          dbName = parsed.pathname.replace(/^\//, "");
          const serverUrl = `${parsed.protocol}//${parsed.username}:${parsed.password}@${parsed.host}`;
          serverConfig = serverUrl;
        } catch (err) {
          // Ignore parsing errors
        }
      } else {
        serverConfig = {
          host: config.host ?? "localhost",
          port: config.port ?? 3306,
          user: config.user,
          password: config.password,
        };
      }

      if (dbName && serverConfig) {
        try {
          await this.retryOperation(async () => {
            const tempConn = (await mysql.createConnection(serverConfig)) as any;
            try {
              await tempConn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
            } finally {
              await tempConn.end().catch(() => {});
            }
          }, 3, 1000);
          console.log(`[dyrected/db-mysql] Database "${dbName}" checked/created successfully`);
        } catch (err: any) {
          console.warn(`[dyrected/db-mysql] Auto-creation of database "${dbName}" skipped/failed:`, err.message);
          if (err.code === "EADDRNOTAVAIL" || err.message?.includes("EADDRNOTAVAIL")) {
            this.handleConnectionError(err);
          }
        }
      }

      const defaultPoolOptions = {
        enableKeepAlive: true,
        keepAliveInitialDelay: 10000,
        connectTimeout: 20000,
        dateStrings: true,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        ...config.poolOptions,
      };

      let pool: any;
      if (config.url) {
        pool = mysql.createPool({
          uri: config.url,
          ...defaultPoolOptions,
        });
      } else {
        pool = mysql.createPool({
          host: config.host ?? "localhost",
          port: config.port ?? 3306,
          user: config.user,
          password: config.password,
          database: config.database,
          ...defaultPoolOptions,
        });
      }

      // Initialize internal tables with retry
      try {
        await this.retryOperation(async () => {
          await pool.query(`
            CREATE TABLE IF NOT EXISTS dyrected_internal (
              \`key\` VARCHAR(255) PRIMARY KEY,
              value JSON NOT NULL
            )
          `);
        }, 3, 1000);
      } catch (err: any) {
        this.handleConnectionError(err);
      }

      return pool;
    })();

    cache.set(cacheKey, { initPromise });

    try {
      this.pool = await initPromise;
      cache.set(cacheKey, { pool: this.pool });
    } catch (error) {
      cache.delete(cacheKey);
      throw error;
    }
  }

  private handleDatabaseError(err: any): never {
    if (err && (err.errno === 1062 || err.code === "ER_DUP_ENTRY" || err.message?.includes("Duplicate entry"))) {
      const { field, value } = parseMysqlDuplicateKey(err.message || "");
      throw new DuplicateKeyError(
        `Duplicate entry${value ? ` '${value}'` : ""} for unique key${field ? ` '${field}'` : ""}`,
        { field, value }
      );
    }
    this.handleConnectionError(err);
  }

  private async query(sql: string, params?: any[]): Promise<any> {
    await this.ensureInitialized();
    try {
      return await this.pool.query(sql, params);
    } catch (err: any) {
      this.handleDatabaseError(err);
    }
  }

  async execute(sql: string, params?: any[]): Promise<any> {
    await this.ensureInitialized();
    try {
      return await this.pool.execute(sql, params);
    } catch (err: any) {
      this.handleDatabaseError(err);
    }
  }

  private getTableName(slug: string): string {
    if (slug.includes(".")) {
      const parts = slug.split(".");
      return parts[parts.length - 1].replace(/`/g, "");
    }
    return slug.startsWith("collection_") ? slug : `collection_${slug}`;
  }

  private async getTableColumns(tableName: string): Promise<string[]> {
    const cached = this.tableColumnsCache.get(tableName);
    if (cached) return cached;
    const [cols] = await this.query(`SHOW COLUMNS FROM \`${tableName}\``);
    const existingCols = cols.map((c: any) => c.Field);
    this.tableColumnsCache.set(tableName, existingCols);
    return existingCols;
  }

  private async ensureTable(slug: string, fields: any[] = [], indexes: any[] = []) {
    // If the table was already ensured in this lifecycle and no new fields are being passed, skip
    if (fields.length === 0 && this.ensuredTables.has(slug)) {
      return;
    }

    // Coordinate concurrency via tableLocks so parallel requests don't collide on table creation/alteration
    if (this.tableLocks.has(slug)) {
      await this.tableLocks.get(slug);
      if (fields.length === 0 && this.ensuredTables.has(slug)) {
        return;
      }
    }

    let resolveLock!: () => void;
    let rejectLock!: (err: any) => void;
    const lockPromise = new Promise<void>((resolve, reject) => {
      resolveLock = resolve;
      rejectLock = reject;
    });
    this.tableLocks.set(slug, lockPromise);

    try {
      const tableName = this.getTableName(slug);
      // AI conversations are looked up by owner and by thread, which MySQL can only index as columns. They
      // are part of the table from the start, so no rows ever need backfilling. Binary collation keeps ids
      // case-sensitive.
      const lookup = tableName.endsWith("_dyrected_ai_threads")
        ? ["projectId", "userId"]
        : tableName.endsWith("_dyrected_ai_messages")
          ? ["threadId"]
          : undefined;
      const lookupColumns = (lookup ?? []).map((name) => `\n          \`${name}\` VARCHAR(191) COLLATE utf8mb4_bin,`).join("");
      const lookupIndex = lookup
        ? `,\n          INDEX \`${resolveIndexName("idx", tableName, ["lookup"])}\` (${lookup.map((name) => `\`${name}\``).join(", ")}${lookup.length === 1 ? ", created_at" : ""})`
        : "";
      await this.query(`
        CREATE TABLE IF NOT EXISTS \`${tableName}\` (
          id VARCHAR(191) PRIMARY KEY,${lookupColumns}
          data JSON NOT NULL,
          created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
          updated_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)${lookupIndex}
        )
      `);

      // Inspect columns for promoted fields
      const existingCols = await this.getTableColumns(tableName);

      // Auto-migrate legacy VARCHAR(36) id column to VARCHAR(191) to prevent "Data too long" errors
      try {
        const [idCols] = await this.query(`SHOW COLUMNS FROM \`${tableName}\` WHERE Field = 'id'`);
        const idCol = idCols?.[0];
        if (idCol && typeof idCol.Type === "string" && idCol.Type.toLowerCase().includes("varchar(36)")) {
          await this.query(`ALTER TABLE \`${tableName}\` MODIFY COLUMN id VARCHAR(191) NOT NULL`);
        }
      } catch {
        // Silently continue if alter fails or insufficient permissions
      }

      const indexedFields = new Set<string>();
      if (Array.isArray(indexes)) {
        for (const idx of indexes) {
          if (Array.isArray(idx.fields)) {
            for (const f of idx.fields) indexedFields.add(f);
          }
        }
      }

      for (const field of fields) {
        const shouldPromote = field.promoted || field.unique || indexedFields.has(field.name);
        if (shouldPromote && !existingCols.includes(field.name)) {
          console.log(`[dyrected/mysql] Promoting field "${field.name}" to column in ${tableName}`);
          const isUniqueOrIndexed = field.unique || indexedFields.has(field.name);
          let sqlType = isUniqueOrIndexed ? "VARCHAR(191)" : "TEXT";
          if (!isUniqueOrIndexed) {
            if ((field.type === "select" || field.type === "radio") && !field.hasMany) sqlType = "VARCHAR(100)";
            else if (field.type === "relationship" && !field.hasMany) sqlType = "VARCHAR(191)";
            else if (field.type === "email") sqlType = "VARCHAR(254)";
          } else if (field.type === "email") {
            sqlType = "VARCHAR(191)";
          }
          if (field.type === "number") sqlType = "DECIMAL(19,4)";
          if (field.type === "money") sqlType = "BIGINT";
          if (field.type === "boolean") sqlType = "TINYINT(1)";
          if (field.type === "date" || field.type === "datetime") sqlType = "DATETIME(3)";
          if (field.type === "textarea" || field.type === "richText" || field.type === "json") sqlType = "LONGTEXT";

          try {
            await this.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${field.name}\` ${sqlType}`);
            existingCols.push(field.name);
            this.tableColumnsCache.set(tableName, existingCols);
          } catch (err: any) {
            // ER_DUP_FIELDNAME (errno 1060): Duplicate column name. Silently ignore if already added concurrently.
            if (err.code === "ER_DUP_FIELDNAME" || err.errno === 1060 || err.message?.includes("Duplicate column name")) {
              // Column already added
            } else {
              throw err;
            }
          }

          // Backfill existing rows where the promoted column is NULL but JSON data contains the field
          const escapedField = field.name.replace(/`/g, "``");
          let castExpr = `JSON_UNQUOTE(JSON_EXTRACT(data, '$.${field.name}'))`;
          if (field.type === "number") {
            castExpr = `IF(JSON_UNQUOTE(JSON_EXTRACT(data, '$.${field.name}')) REGEXP '^-?[0-9]+(\\\\.[0-9]+)?([eE][+-]?[0-9]+)?$', CAST(JSON_UNQUOTE(JSON_EXTRACT(data, '$.${field.name}')) AS DECIMAL(19,4)), NULL)`;
          } else if (field.type === "money") {
            castExpr = `IF(JSON_UNQUOTE(JSON_EXTRACT(data, '$.${field.name}')) REGEXP '^-?[0-9]+$', CAST(JSON_UNQUOTE(JSON_EXTRACT(data, '$.${field.name}')) AS SIGNED), NULL)`;
          } else if (field.type === "boolean") {
            castExpr = `IF(JSON_UNQUOTE(JSON_EXTRACT(data, '$.${field.name}')) IN ('true', '1'), 1, 0)`;
          } else if (field.type === "date" || field.type === "datetime") {
            castExpr = `STR_TO_DATE(LEFT(JSON_UNQUOTE(JSON_EXTRACT(data, '$.${field.name}')), 23), '%Y-%m-%d %H:%i:%s.%f')`;
          }

          try {
            await this.query(
              `UPDATE \`${tableName}\` SET \`${escapedField}\` = ${castExpr} WHERE \`${escapedField}\` IS NULL AND JSON_CONTAINS_PATH(data, 'one', '$.${field.name}')`
            );
          } catch {
            // Ignore backfill errors
          }
        }
      }

      // Ensure indexes exist
      const rawIndices = await this.query(`SHOW INDEX FROM \`${tableName}\``);
      const existingIndicesRows: any[] = Array.isArray(rawIndices?.[0])
        ? rawIndices[0]
        : Array.isArray(rawIndices)
          ? rawIndices
          : [];
      const existingIndexNames = new Set(existingIndicesRows.map((r: any) => r?.Key_name).filter(Boolean));

      // 1. Single-field unique constraints
      for (const field of fields) {
        if (field.unique) {
          const idxName = resolveIndexName("uniq", tableName, [field.name]);
          if (!existingIndexNames.has(idxName) && !existingIndexNames.has(field.name) && !this.failedIndexes.has(idxName)) {
            try {
              const [colInfoRows] = await this.query(`SHOW COLUMNS FROM \`${tableName}\` WHERE Field = ?`, [field.name]);
              const colType = colInfoRows?.[0]?.Type?.toLowerCase() || "";
              if (colType.includes("text")) {
                await this.query(`ALTER TABLE \`${tableName}\` MODIFY COLUMN \`${field.name}\` VARCHAR(191)`);
              }
            } catch {
              // ignore
            }
            try {
              await this.query(`ALTER TABLE \`${tableName}\` ADD UNIQUE INDEX \`${idxName}\` (\`${field.name}\`)`);
              existingIndexNames.add(idxName);
            } catch (err: any) {
              if (err.errno !== 1061 && err.code !== "ER_DUP_KEYNAME") {
                this.failedIndexes.add(idxName);
                if (err.errno === 1062 || err.code === "ER_DUP_ENTRY") {
                  console.warn(
                    `[dyrected/mysql] Could not create unique index ${idxName} on ${tableName} because duplicate values already exist: ${err.message}. To enforce uniqueness, remove duplicate records.`
                  );
                } else {
                  console.warn(`[dyrected/mysql] Could not create unique index ${idxName} on ${tableName}:`, err.message);
                }
              }
            }
          }
        }
      }

      // 2. Collection composite/custom indexes
      if (Array.isArray(indexes)) {
        for (const idx of indexes) {
          if (!Array.isArray(idx.fields) || idx.fields.length === 0) continue;
          const isUnique = Boolean(idx.unique);
          const idxName = idx.name || resolveIndexName(isUnique ? "uniq" : "idx", tableName, idx.fields);
          if (!existingIndexNames.has(idxName) && !this.failedIndexes.has(idxName)) {
            for (const fName of idx.fields) {
              try {
                const [colInfoRows] = await this.query(`SHOW COLUMNS FROM \`${tableName}\` WHERE Field = ?`, [fName]);
                const colType = colInfoRows?.[0]?.Type?.toLowerCase() || "";
                if (colType.includes("text")) {
                  await this.query(`ALTER TABLE \`${tableName}\` MODIFY COLUMN \`${fName}\` VARCHAR(191)`);
                }
              } catch {
                // ignore
              }
            }
            const uniqueKeyword = isUnique ? "UNIQUE " : "";
            const colList = idx.fields.map((f: string) => `\`${f.replace(/`/g, "``")}\``).join(", ");
            try {
              await this.query(`ALTER TABLE \`${tableName}\` ADD ${uniqueKeyword}INDEX \`${idxName}\` (${colList})`);
              existingIndexNames.add(idxName);
            } catch (err: any) {
              if (err.errno !== 1061 && err.code !== "ER_DUP_KEYNAME") {
                this.failedIndexes.add(idxName);
                if (err.errno === 1062 || err.code === "ER_DUP_ENTRY") {
                  console.warn(
                    `[dyrected/mysql] Could not create ${isUnique ? "unique " : ""}index ${idxName} on ${tableName} because duplicate values already exist: ${err.message}. To enforce uniqueness, remove duplicate records.`
                  );
                } else {
                  console.warn(`[dyrected/mysql] Could not create index ${idxName} on ${tableName}:`, err.message);
                }
              }
            }
          }
        }
      }

      this.ensuredTables.add(slug);
      resolveLock();
    } catch (err) {
      rejectLock(err);
      throw err;
    } finally {
      this.tableLocks.delete(slug);
    }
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
    if (!this.inTransaction) await this.ensureTable(args.collection);
    const tableName = this.getTableName(args.collection);

    const limit = args.limit ?? 10;
    const page = args.page ?? 1;
    const offset = (page - 1) * limit;

    // Inspect columns for promoted fields
    const existingCols = await this.getTableColumns(tableName);

    // Build WHERE clause via shared DSL translator (MySQL JSON path syntax)
    let whereSql = "";
    let whereParams: any[] = [];
    if (args.where && Object.keys(args.where).length > 0) {
      const result = parseSqlWhere(
        this.coerceWhereValues(args.collection, args.where),
        (field: string) => {
          if (field === "id") return "`id`";
          if (field === "createdAt" || field === "created_at") return "`created_at`";
          if (field === "updatedAt" || field === "updated_at") return "`updated_at`";
          if (existingCols.includes(field) && !["id", "data"].includes(field)) {
            return `\`${field}\``;
          }
          return jsonWhereExpr(field, this.fieldType(args.collection, field));
        },
        "?",
        "LIKE",
        this.sqlWhereOptions(args.collection),
      );
      whereSql = `WHERE ${result.sql}`;
      whereParams = result.params;
    }

    const sort = normalizeMysqlSort(
      args.sort,
      existingCols,
      this.collectionConfigs.get(args.collection)?.fields,
    );
    const lock = (this.inTransaction || args.lock === "for-update") ? " FOR UPDATE" : "";

    // Count with filter applied for accurate pagination
    const [countRows] = await this.query(
      `SELECT COUNT(*) AS total FROM \`${tableName}\` ${whereSql}`,
      whereParams,
    );
    const total = Number(countRows[0].total);

    // Fetch page of data
    const [rows] = await this.query(
      `SELECT * FROM \`${tableName}\` ${whereSql} ORDER BY ${sort} LIMIT ? OFFSET ?${lock}`,
      [...whereParams, limit, offset],
    );

    const dateCols = this.dateColumns(args.collection);
    const numberCols = this.numberColumns(args.collection);
    const docs = rows.map((r: any) => {
      const parsedData = JSON.parse(typeof r.data === "string" ? r.data : JSON.stringify(r.data));
      const promotedOverlay: Record<string, any> = {};
      for (const col of existingCols) {
        if (!["id", "data", "created_at", "updated_at"].includes(col) && r[col] !== undefined && r[col] !== null) {
          promotedOverlay[col] = this.promotedValue(r[col], dateCols.has(col), numberCols.has(col));
        }
      }
      return this.withBooleans(args.collection, {
        id: r.id,
        ...parsedData,
        ...promotedOverlay,
        createdAt: fromDatetimeColumn(r.created_at),
        updatedAt: fromDatetimeColumn(r.updated_at),
      });
    });

    const totalPages = Math.ceil(total / limit);
    return {
      docs,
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
      return found.docs[0] ?? null;
    }
    if (params.id === undefined) throw new Error("findOne requires either id or where");
    if (!this.inTransaction) await this.ensureTable(params.collection);
    const tableName = this.getTableName(params.collection);
    const lock = (this.inTransaction || params.lock === "for-update") ? " FOR UPDATE" : "";
    const [rows] = await this.query(`SELECT * FROM \`${tableName}\` WHERE id = ?${lock}`, [params.id]);
    const row = rows[0];
    if (!row) return null;

    const parsedData = JSON.parse(typeof row.data === "string" ? row.data : JSON.stringify(row.data));
    const existingCols = await this.getTableColumns(tableName);
    const dateCols = this.dateColumns(params.collection);
    const numberCols = this.numberColumns(params.collection);
    const promotedOverlay: Record<string, any> = {};
    for (const col of existingCols) {
      if (!["id", "data", "created_at", "updated_at"].includes(col) && row[col] !== undefined && row[col] !== null) {
        promotedOverlay[col] = this.promotedValue(row[col], dateCols.has(col), numberCols.has(col));
      }
    }
    return this.withBooleans(params.collection, {
      id: row.id,
      ...parsedData,
      ...promotedOverlay,
      createdAt: fromDatetimeColumn(row.created_at),
      updatedAt: fromDatetimeColumn(row.updated_at),
    });
  }

  /**
   * MySQL has no boolean type: a promoted column, and the JSON copy made from it on update, hold 1 or 0. Give a
   * boolean field back its own type.
   */
  private withBooleans<T extends Record<string, any>>(collection: string, doc: T): T {
    for (const field of this.collectionConfigs.get(collection)?.fields ?? []) {
      if (field.type !== "boolean" || !field.name) continue;
      const value = doc[field.name];
      if (value === 0 || value === 1) (doc as Record<string, any>)[field.name] = value === 1;
    }
    return doc;
  }

  async create(params: { collection: string; data: any }) {
    if (!this.inTransaction) await this.ensureTable(params.collection);
    const tableName = this.getTableName(params.collection);

    // Inspect columns for promoted fields
    const existingCols = await this.getTableColumns(tableName);

    const colConfig = this.collectionConfigs.get(params.collection);
    const id = params.data.id ?? generateDocumentId(colConfig || params.collection);
    const now = new Date().toISOString().replace("T", " ").replace("Z", "");
    const createdAt = params.data.createdAt ? toDatetimeColumn(params.data.createdAt) : now;
    const updatedAt = params.data.updatedAt ? toDatetimeColumn(params.data.updatedAt) : now;

    const data = { ...params.data };
    delete data.id;
    delete data.createdAt;
    delete data.updatedAt;

    // Extract promoted fields
    const dateCols = this.dateColumns(params.collection);
    const promotedValues: Record<string, any> = {};
    for (const col of existingCols) {
      if (["id", "data", "created_at", "updated_at"].includes(col)) continue;
      if (data[col] !== undefined) {
        promotedValues[col] = dateCols.has(col) ? toDatetimeColumn(data[col]) : data[col];
      }
    }

    const colNames = ["id", "data", "created_at", "updated_at", ...Object.keys(promotedValues).map((k) => `\`${k}\``)];
    const placeholders = colNames.map(() => "?").join(", ");
    const values = [id, JSON.stringify(data), createdAt, updatedAt, ...Object.values(promotedValues)];

    await this.query(`INSERT INTO \`${tableName}\` (${colNames.join(", ")}) VALUES (${placeholders})`, values);
    return { id, ...data, ...promotedValues, ...this.isoDates(dateCols, promotedValues), createdAt: fromDatetimeColumn(createdAt), updatedAt: fromDatetimeColumn(updatedAt) };
  }

  async update(params: { collection: string; id?: string; where?: any; data: any }): Promise<any> {
    if (!this.inTransaction) await this.ensureTable(params.collection);
    const tableName = this.getTableName(params.collection);
    const existingCols = await this.getTableColumns(tableName);
    const now = new Date().toISOString().replace("T", " ").replace("Z", "");

    // Build WHERE clause
    let whereSql = "";
    let whereParams: any[] = [];
    if (params.id) {
      whereSql = "WHERE id = ?";
      whereParams = [params.id];
      if (params.where && Object.keys(params.where).length > 0) {
        const parsed = parseSqlWhere(
          this.coerceWhereValues(params.collection, params.where),
          (field: string) => {
            if (field === "id") return "`id`";
            if (field === "createdAt" || field === "created_at") return "`created_at`";
            if (field === "updatedAt" || field === "updated_at") return "`updated_at`";
            if (existingCols.includes(field) && !["id", "data"].includes(field)) {
              return `\`${field}\``;
            }
            return jsonWhereExpr(field, this.fieldType(params.collection, field));
          },
          "?",
          "LIKE",
          this.sqlWhereOptions(params.collection),
        );
        whereSql += ` AND (${parsed.sql})`;
        whereParams.push(...parsed.params);
      }
    } else if (params.where && Object.keys(params.where).length > 0) {
      const parsed = parseSqlWhere(
        this.coerceWhereValues(params.collection, params.where),
        (field: string) => {
          if (field === "id") return "`id`";
          if (field === "createdAt" || field === "created_at") return "`created_at`";
          if (field === "updatedAt" || field === "updated_at") return "`updated_at`";
          if (existingCols.includes(field) && !["id", "data"].includes(field)) {
            return `\`${field}\``;
          }
          return jsonWhereExpr(field, this.fieldType(params.collection, field));
        },
        "?",
        "LIKE",
        this.sqlWhereOptions(params.collection),
      );
      whereSql = `WHERE ${parsed.sql}`;
      whereParams = parsed.params;
    } else {
      throw new Error("update requires either id or where clause");
    }

    const setClauses: string[] = [];
    const setParams: any[] = [];
    const jsonPaths: string[] = [];
    const jsonParams: any[] = [];

    const dateColsForUpdate = this.dateColumns(params.collection);
    for (const [key, val] of Object.entries(params.data)) {
      if (["id", "createdAt", "updatedAt"].includes(key)) continue;
      // The key is written into the SQL as a JSON path.
      assertFieldName(key);

      const isPromoted = existingCols.includes(key) && !["id", "data", "created_at", "updated_at"].includes(key);

      if (isNumericOp(val)) {
        const delta = Number((val.increment ?? 0) - (val.decrement ?? 0));
        if (isPromoted) {
          const escapedCol = escapeMysqlIdentifier(key);
          setClauses.push(`${escapedCol} = COALESCE(${escapedCol}, 0) + ?`);
          setParams.push(delta);
          jsonPaths.push(`'$.${key}', ${escapedCol}`);
        } else {
          jsonPaths.push(`'$.${key}', CAST(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(data, '$.${key}')), 0) AS DECIMAL(19,4)) + ?`);
          jsonParams.push(delta);
        }
      } else {
        if (isPromoted) {
          const escapedCol = escapeMysqlIdentifier(key);
          setClauses.push(`${escapedCol} = ?`);
          setParams.push(dateColsForUpdate.has(key) ? toDatetimeColumn(val) : val);
          jsonPaths.push(`'$.${key}', ${escapedCol}`);
        } else if (val === null) {
          jsonPaths.push(`'$.${key}', CAST('null' AS JSON)`);
        } else if (typeof val === "object") {
          jsonPaths.push(`'$.${key}', CAST(? AS JSON)`);
          jsonParams.push(JSON.stringify(val));
        } else {
          jsonPaths.push(`'$.${key}', ?`);
          jsonParams.push(val);
        }
      }
    }

    setClauses.push("updated_at = ?");
    setParams.push(now);

    if (jsonPaths.length > 0) {
      setClauses.push(`data = JSON_SET(COALESCE(data, '{}'), ${jsonPaths.join(", ")})`);
      setParams.push(...jsonParams);
    }

    const updateSql = `UPDATE \`${tableName}\` SET ${setClauses.join(", ")} ${whereSql}`;
    const [res] = await this.query(updateSql, [...setParams, ...whereParams]);

    let targetId = params.id;
    if (!targetId && params.where) {
      const found = await this.find({ collection: params.collection, where: params.where, limit: 1 });
      targetId = found.docs[0]?.id;
    }

    if (targetId) {
      const doc = await this.findOne({ collection: params.collection, id: targetId });
      if (doc) {
        (doc as any).affectedRows = res?.affectedRows ?? 0;
        return doc;
      }
    }

    return { id: targetId, ...params.data, affectedRows: res?.affectedRows ?? 0, updatedAt: now };
  }

  /** Re-expresses bound date values as ISO strings for the document returned from a write. */
  private isoDates(dateCols: Set<string>, values: Record<string, any>): Record<string, any> {
    const out: Record<string, any> = {};
    for (const col of dateCols) if (col in values) out[col] = fromDatetimeColumn(values[col]);
    return out;
  }

  private dateColumns(collection: string): Set<string> {
    return new Set<string>(
      (this.collectionConfigs.get(collection)?.fields ?? [])
        .filter((f: any) => DATE_TYPES.has(f.type) && f.name)
        .map((f: any) => f.name),
    );
  }

  /**
   * Promoted `number` fields sit in DECIMAL columns, which the driver returns as
   * strings ("1797231717314.0000"). Read them back as numbers, like the JSON copy.
   */
  private numberColumns(collection: string): Set<string> {
    return new Set<string>(
      (this.collectionConfigs.get(collection)?.fields ?? [])
        .filter((f: any) => f.type === "number" && f.name)
        .map((f: any) => f.name),
    );
  }

  /** One promoted column value as the API exposes it: ISO dates, real numbers, everything else as stored. */
  private promotedValue(value: unknown, isDate: boolean, isNumber: boolean): unknown {
    if (isDate) return fromDatetimeColumn(value);
    if (isNumber && (typeof value === "string" || typeof value === "bigint")) {
      const asNumber = Number(value);
      return Number.isNaN(asNumber) ? value : asNumber;
    }
    return value;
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
      dialect: "mysql" as const,
      listFields: getListFields(this.collectionConfigs.get(collection)?.fields),
      getJsonRawField: (field: string) => `JSON_EXTRACT(data, '$.${field}')`,
    };
  }

  async sync(collections: any[]) {
    for (const col of collections) {
      this.collectionConfigs.set(col.slug, col);
      await this.ensureTable(col.slug, col.fields, col.indexes);
    }
  }

  async delete(params: { collection: string; id: string }) {
    if (!this.inTransaction) await this.ensureTable(params.collection);
    const tableName = this.getTableName(params.collection);
    await this.query(`DELETE FROM \`${tableName}\` WHERE id = ?`, [params.id]);
  }

  async getGlobal(params: { slug: string }) {
    const [rows] = await this.query("SELECT value FROM dyrected_internal WHERE `key` = ?", [
      `global_${params.slug}`,
    ]);
    const row = rows[0];
    if (!row) return {};
    return typeof row.value === "string" ? JSON.parse(row.value) : row.value;
  }

  async updateGlobal(params: { slug: string; data: any }) {
    await this.execute(
      "INSERT INTO dyrected_internal (`key`, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)",
      [`global_${params.slug}`, JSON.stringify(params.data)],
    );
    return params.data;
  }

  async transaction<T>(callback: (db: DatabaseAdapter) => Promise<T>): Promise<T> {
    await this.ensureInitialized();
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      const scoped = Object.create(this) as MysqlAdapter;
      scoped.pool = connection;
      scoped.initPromise = Promise.resolve();
      scoped.inTransaction = true;
      const result = await callback(scoped);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /** Gracefully close the connection pool. Call on process exit. */
  async close() {
    if (this.pool) {
      await this.pool.end();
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

    const tableName = this.getTableName(args.collection);
    if (!this.inTransaction) await this.ensureTable(args.collection);

    // Inspect promoted columns.
    const existingCols = await this.getTableColumns(tableName);

    const toFieldExpr = (field: string): string => {
      if (field === "createdAt") return "`created_at`";
      if (field === "updatedAt") return "`updated_at`";
      if (existingCols.includes(field) && !["id", "data"].includes(field)) {
        return `\`${field}\``;
      }
      return jsonWhereExpr(assertFieldName(field));
    };

    /**
     * Safe cast: invalid values become NULL.
     * MySQL REGEXP check ensures only numeric-looking strings are cast.
     */
    const toCastExpr = (rawField: string, cast: string | undefined): string => {
      const base = toFieldExpr(rawField);
      if (cast === "string") return base;
      if (cast === "boolean") return `IF(${base} IS NOT NULL, IF(${base} IN ('true','1'), 1, 0), NULL)`;
      if (cast === "date") return `IF(${base} REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}', CAST(${base} AS DATETIME), NULL)`;
      // number / integer / float — safe NULL on invalid input
      const sqlType = cast === "integer" ? "SIGNED" : "DECIMAL(20,6)";
      return `IF(${base} REGEXP '^-?[0-9]+(\\\\.[0-9]+)?([eE][+-]?[0-9]+)?$', CAST(${base} AS ${sqlType}), NULL)`;
    };

    const toDistinctValues = (raw: unknown): unknown[] => {
      const parsed = Array.isArray(raw) ? raw : typeof raw === "string" ? JSON.parse(raw) : (raw ?? []);
      if (!Array.isArray(parsed)) return [];
      return Array.from(new Set(parsed.filter((v: unknown) => v !== null && v !== undefined)));
    };

    const groupFieldType = args.groupBy
      ? (this.collectionConfigs.get(args.collection)?.fields ?? []).find((f: any) => f.name === args.groupBy)?.type
      : undefined;
    const groupKeyOf = (raw: unknown): string => normalizeGroupKey(raw, groupFieldType);

    const selectParts: string[] = [];
    const allParams: any[] = [];
    const isDistinctMap: Record<string, boolean> = {};

    for (const [name, op] of Object.entries(args.aggregates)) {
      let whereSql: string | null = null;
      if (op.where && Object.keys(op.where).length > 0) {
        const parsed = parseSqlWhere(this.coerceWhereValues(args.collection, op.where), toFieldExpr, "?", "LIKE", this.sqlWhereOptions(args.collection));
        whereSql = parsed.sql;
        allParams.push(...parsed.params);
      }

      let aggExpr: string;
      if ("countDistinct" in op && typeof op.countDistinct === "string") {
        const fieldExpr = toFieldExpr(op.countDistinct);
        aggExpr = whereSql
          ? `COUNT(DISTINCT IF(${whereSql}, ${fieldExpr}, NULL))`
          : `COUNT(DISTINCT ${fieldExpr})`;
      } else if ("distinct" in op && typeof op.distinct === "string") {
        // MySQL has no DISTINCT for JSON_ARRAYAGG, so the values are collected and de-duplicated below.
        isDistinctMap[name] = true;
        const fieldExpr = toFieldExpr(op.distinct);
        aggExpr = whereSql
          ? `COALESCE(JSON_ARRAYAGG(IF(${whereSql}, ${fieldExpr}, NULL)), JSON_ARRAY())`
          : `COALESCE(JSON_ARRAYAGG(${fieldExpr}), JSON_ARRAY())`;
      } else if ("count" in op) {
        aggExpr = whereSql ? `COUNT(IF(${whereSql}, 1, NULL))` : `COUNT(*)`;
      } else if (op.sum) {
        const val = toCastExpr(op.sum, op.cast);
        aggExpr = whereSql ? `SUM(IF(${whereSql}, ${val}, NULL))` : `SUM(${val})`;
      } else if (op.avg) {
        const val = toCastExpr(op.avg, op.cast);
        // AVG over DECIMAL keeps only ~10 digits; DOUBLE matches the precision of the other adapters.
        aggExpr = whereSql ? `CAST(AVG(IF(${whereSql}, ${val}, NULL)) AS DOUBLE)` : `CAST(AVG(${val}) AS DOUBLE)`;
      } else if (op.min) {
        const val = toCastExpr(op.min, op.cast);
        aggExpr = whereSql ? `MIN(IF(${whereSql}, ${val}, NULL))` : `MIN(${val})`;
      } else if (op.max) {
        const val = toCastExpr(op.max, op.cast);
        aggExpr = whereSql ? `MAX(IF(${whereSql}, ${val}, NULL))` : `MAX(${val})`;
      } else {
        aggExpr = whereSql ? `COUNT(IF(${whereSql}, 1, NULL))` : `COUNT(*)`;
      }

      selectParts.push(
        `${aggExpr} AS \`${name.replace(/`/g, "``")}\``,
      );
    }

    if (args.groupBy) {
      const groupCol = toFieldExpr(args.groupBy);
      const query = `SELECT ${groupCol} AS \`__group_key\`, ${selectParts.join(", ")} FROM \`${tableName}\` GROUP BY ${groupCol}`;
      const [rows] = await this.query(query, allParams);

      const groups: Record<string, Record<string, any>> = {};
      for (const row of (rows ?? [])) {
        const key = groupKeyOf(row.__group_key);
        const groupResult: Record<string, any> = {};
        for (const name of Object.keys(args.aggregates)) {
          const raw = row[name];
          if (isDistinctMap[name]) {
            groupResult[name] = toDistinctValues(raw);
          } else {
            groupResult[name] = raw === null || raw === undefined ? null : Number(raw);
          }
        }
        groups[key] = groupResult;
      }
      return { groups };
    }

    const query = `SELECT ${selectParts.join(", ")} FROM \`${tableName}\``;
    const [rows] = await this.query(query, allParams);
    const row = rows[0] ?? {};

    const result: Record<string, any> = {};
    for (const name of Object.keys(args.aggregates)) {
      const raw = row[name];
      const op = args.aggregates[name];
      if (isDistinctMap[name]) {
        result[name] = toDistinctValues(raw);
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
    const cache = getSharedMysqlClientCache();
    const cacheKey = getMysqlCacheKey(this.config);
    cache.delete(cacheKey);
    this.ensuredTables.clear();
    this.failedIndexes.clear();
    this.tableColumnsCache.clear();
    if (this.initPromise) {
      try {
        await this.initPromise;
      } catch {
        // Ignore initialization failure during disconnect
      }
    }
    if (this.pool && typeof this.pool.end === "function") {
      await this.pool.end().catch(() => {});
    }
    this.initPromise = null;
    this.pool = null;
  }
}

export async function closeAllMysqlClients(): Promise<void> {
  const cache = getSharedMysqlClientCache();
  const entries = Array.from(cache.values());
  cache.clear();
  for (const entry of entries) {
    try {
      const pool = entry.pool || (await entry.initPromise);
      if (pool && typeof pool.end === "function") {
        await pool.end().catch(() => {});
      }
    } catch {
      // Ignore errors during pool teardown
    }
  }
}

export const mysqlAdapter = (config: MysqlAdapterConfig) => new MysqlAdapter(config);
