import { afterAll } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MongoAdapter } from "../db-mongodb/src/index.js";
import { MysqlAdapter } from "../db-mysql/src/index.js";
import { PostgresAdapter } from "../db-postgres/src/index.js";
import { SqliteAdapter } from "../db-sqlite/src/index.js";
import { B2StorageAdapter } from "../storage-b2/src/index.js";
import { CloudinaryStorageAdapter } from "../storage-cloudinary/src/index.js";
import { LocalStorageAdapter } from "../storage-local/src/index.js";
import { S3StorageAdapter } from "../storage-s3/src/index.js";
import { runDatabaseAdapterContract, runAggregateAdapterContract, runIntegrityAndConcurrencyAdapterContract, runTrashAndRetentionAdapterContract } from "./database-contract.js";
import { runStorageAdapterContract } from "./storage-contract.js";
import { runMultiTenantE2E } from "./multi-tenant.e2e.js";
import { runServerClientE2E } from "./server-client.e2e.js";
import { runEndpointsE2E } from "./endpoints.e2e.js";
import { runSeoPluginE2E } from "./plugin-seo.e2e.js";
import { runMcpE2E } from "./mcp.e2e.js";

const tempPaths: string[] = [];

afterAll(async () => {
  await Promise.all(
    tempPaths.map((path) => rm(path, { recursive: true, force: true })),
  );
});

runDatabaseAdapterContract(
  "SQLite",
  () => new SqliteAdapter({ filename: ":memory:" }),
);

runDatabaseAdapterContract(
  "PostgreSQL",
  () => new PostgresAdapter({ url: process.env.TEST_POSTGRES_URL! }),
  { skip: !process.env.TEST_POSTGRES_URL },
);

runDatabaseAdapterContract(
  "MySQL",
  () => new MysqlAdapter({ url: process.env.TEST_MYSQL_URL! }),
  { skip: !process.env.TEST_MYSQL_URL },
);

runDatabaseAdapterContract(
  "MongoDB",
  () =>
    new MongoAdapter({
      url: process.env.TEST_MONGODB_URL!,
      dbName: process.env.TEST_MONGODB_DB || "dyrected_contract",
    }),
  { skip: !process.env.TEST_MONGODB_URL },
);

runAggregateAdapterContract(
  "SQLite",
  () => new SqliteAdapter({ filename: ":memory:" }),
);

runAggregateAdapterContract(
  "PostgreSQL",
  () => new PostgresAdapter({ url: process.env.TEST_POSTGRES_URL! }),
  { skip: !process.env.TEST_POSTGRES_URL },
);

runAggregateAdapterContract(
  "MySQL",
  () => new MysqlAdapter({ url: process.env.TEST_MYSQL_URL! }),
  { skip: !process.env.TEST_MYSQL_URL },
);

runAggregateAdapterContract(
  "MongoDB",
  () =>
    new MongoAdapter({
      url: process.env.TEST_MONGODB_URL!,
      dbName: process.env.TEST_MONGODB_DB || "dyrected_contract",
    }),
  { skip: !process.env.TEST_MONGODB_URL },
);

runIntegrityAndConcurrencyAdapterContract(
  "SQLite",
  () => new SqliteAdapter({ filename: ":memory:" }),
);

runIntegrityAndConcurrencyAdapterContract(
  "PostgreSQL",
  () => new PostgresAdapter({ url: process.env.TEST_POSTGRES_URL! }),
  { skip: !process.env.TEST_POSTGRES_URL },
);

runIntegrityAndConcurrencyAdapterContract(
  "MySQL",
  () => new MysqlAdapter({ url: process.env.TEST_MYSQL_URL! }),
  { skip: !process.env.TEST_MYSQL_URL },
);

runIntegrityAndConcurrencyAdapterContract(
  "MongoDB",
  () =>
    new MongoAdapter({
      url: process.env.TEST_MONGODB_URL!,
      dbName: process.env.TEST_MONGODB_DB || "dyrected_contract",
    }),
  { skip: !process.env.TEST_MONGODB_URL },
);

runTrashAndRetentionAdapterContract(
  "SQLite",
  () => new SqliteAdapter({ filename: ":memory:" }),
);

runTrashAndRetentionAdapterContract(
  "PostgreSQL",
  () => new PostgresAdapter({ url: process.env.TEST_POSTGRES_URL! }),
  { skip: !process.env.TEST_POSTGRES_URL },
);

runTrashAndRetentionAdapterContract(
  "MySQL",
  () => new MysqlAdapter({ url: process.env.TEST_MYSQL_URL! }),
  { skip: !process.env.TEST_MYSQL_URL },
);

runTrashAndRetentionAdapterContract(
  "MongoDB",
  () =>
    new MongoAdapter({
      url: process.env.TEST_MONGODB_URL!,
      dbName: process.env.TEST_MONGODB_DB || "dyrected_contract",
    }),
  { skip: !process.env.TEST_MONGODB_URL },
);

runStorageAdapterContract("Local", async () => {
  const uploadDir = await mkdtemp(join(tmpdir(), "dyrected-storage-contract-"));
  tempPaths.push(uploadDir);
  return new LocalStorageAdapter({ uploadDir, staticUrlPrefix: "/uploads" });
});

const runCloudStorageContracts = process.env.RUN_STORAGE_CONTRACTS === "true";

runStorageAdapterContract(
  "S3",
  () =>
    new S3StorageAdapter({
      bucket: process.env.TEST_S3_BUCKET!,
      region: process.env.TEST_S3_REGION!,
      endpoint: process.env.TEST_S3_ENDPOINT,
      baseUrl: process.env.TEST_S3_BASE_URL,
      credentials: {
        accessKeyId: process.env.TEST_S3_ACCESS_KEY_ID!,
        secretAccessKey: process.env.TEST_S3_SECRET_ACCESS_KEY!,
      },
    }),
  { skip: !runCloudStorageContracts || !process.env.TEST_S3_BUCKET },
);

runStorageAdapterContract(
  "Backblaze B2",
  () =>
    new B2StorageAdapter({
      applicationKeyId: process.env.TEST_B2_KEY_ID!,
      applicationKey: process.env.TEST_B2_APPLICATION_KEY!,
      bucketId: process.env.TEST_B2_BUCKET_ID!,
      bucketName: process.env.TEST_B2_BUCKET_NAME!,
      baseUrl: process.env.TEST_B2_BASE_URL,
    }),
  { skip: !runCloudStorageContracts || !process.env.TEST_B2_BUCKET_ID },
);

runStorageAdapterContract(
  "Cloudinary",
  () =>
    new CloudinaryStorageAdapter({
      cloudName: process.env.TEST_CLOUDINARY_CLOUD_NAME!,
      apiKey: process.env.TEST_CLOUDINARY_API_KEY!,
      apiSecret: process.env.TEST_CLOUDINARY_API_SECRET!,
      folder: "dyrected-contract-tests",
    }),
  {
    skip: !runCloudStorageContracts || !process.env.TEST_CLOUDINARY_CLOUD_NAME,
  },
);

runMultiTenantE2E("SQLite", () => new SqliteAdapter({ filename: ":memory:" }));

runMultiTenantE2E(
  "PostgreSQL",
  () => new PostgresAdapter({ url: process.env.TEST_POSTGRES_URL! }),
  { skip: !process.env.TEST_POSTGRES_URL },
);

runMultiTenantE2E(
  "MySQL",
  () => new MysqlAdapter({ url: process.env.TEST_MYSQL_URL! }),
  { skip: !process.env.TEST_MYSQL_URL },
);

runMultiTenantE2E(
  "MongoDB",
  () =>
    new MongoAdapter({
      url: process.env.TEST_MONGODB_URL!,
      dbName: process.env.TEST_MONGODB_DB || "dyrected_contract",
    }),
  { skip: !process.env.TEST_MONGODB_URL },
);

runServerClientE2E("SQLite", () => new SqliteAdapter({ filename: ":memory:" }));

runServerClientE2E(
  "PostgreSQL",
  () => new PostgresAdapter({ url: process.env.TEST_POSTGRES_URL! }),
  { skip: !process.env.TEST_POSTGRES_URL },
);

runServerClientE2E(
  "MySQL",
  () => new MysqlAdapter({ url: process.env.TEST_MYSQL_URL! }),
  { skip: !process.env.TEST_MYSQL_URL },
);

runServerClientE2E(
  "MongoDB",
  () =>
    new MongoAdapter({
      url: process.env.TEST_MONGODB_URL!,
      dbName: process.env.TEST_MONGODB_DB || "dyrected_contract",
    }),
  { skip: !process.env.TEST_MONGODB_URL },
);

runEndpointsE2E("SQLite", () => new SqliteAdapter({ filename: ":memory:" }));

runEndpointsE2E(
  "PostgreSQL",
  () => new PostgresAdapter({ url: process.env.TEST_POSTGRES_URL! }),
  { skip: !process.env.TEST_POSTGRES_URL },
);

runEndpointsE2E(
  "MySQL",
  () => new MysqlAdapter({ url: process.env.TEST_MYSQL_URL! }),
  { skip: !process.env.TEST_MYSQL_URL },
);

runEndpointsE2E(
  "MongoDB",
  () =>
    new MongoAdapter({
      url: process.env.TEST_MONGODB_URL!,
      dbName: process.env.TEST_MONGODB_DB || "dyrected_contract",
    }),
  { skip: !process.env.TEST_MONGODB_URL },
);

runSeoPluginE2E("SQLite", () => new SqliteAdapter({ filename: ":memory:" }));

runSeoPluginE2E(
  "PostgreSQL",
  () => new PostgresAdapter({ url: process.env.TEST_POSTGRES_URL! }),
  { skip: !process.env.TEST_POSTGRES_URL },
);

runSeoPluginE2E(
  "MySQL",
  () => new MysqlAdapter({ url: process.env.TEST_MYSQL_URL! }),
  { skip: !process.env.TEST_MYSQL_URL },
);

runSeoPluginE2E(
  "MongoDB",
  () =>
    new MongoAdapter({
      url: process.env.TEST_MONGODB_URL!,
      dbName: process.env.TEST_MONGODB_DB || "dyrected_contract",
    }),
  { skip: !process.env.TEST_MONGODB_URL },
);

runMcpE2E("SQLite", () => new SqliteAdapter({ filename: ":memory:" }));
runMcpE2E("PostgreSQL", () => new PostgresAdapter({ url: process.env.TEST_POSTGRES_URL! }), { skip: !process.env.TEST_POSTGRES_URL });
runMcpE2E("MySQL", () => new MysqlAdapter({ url: process.env.TEST_MYSQL_URL! }), { skip: !process.env.TEST_MYSQL_URL });
runMcpE2E(
  "MongoDB",
  () => new MongoAdapter({ url: process.env.TEST_MONGODB_URL!, dbName: process.env.TEST_MONGODB_DB || "dyrected_contract" }),
  { skip: !process.env.TEST_MONGODB_URL },
);
