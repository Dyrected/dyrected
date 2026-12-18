import { defineConfig } from "vitest/config";

// Loading the admin entry pulls in the whole admin UI, which takes a few seconds the first time.
export default defineConfig({ test: { include: ["test/**/*.test.{ts,tsx}"], environment: "node", testTimeout: 30_000 } });
