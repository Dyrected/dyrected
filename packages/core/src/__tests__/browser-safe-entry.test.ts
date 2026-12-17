import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : sourceFiles(path);
    return /\.ts$/.test(name) && !/\.d\.ts$/.test(name) ? [path] : [];
  });
}

/**
 * `@dyrected/admin` bundles `@dyrected/core` into a browser build. A bundler follows even a lazy `import()`,
 * so a module the main entry reaches must not load the Server API, or the browser bundle gets the database
 * services and the logger (pino), which crash with "dynamic usage of require is not supported".
 */
describe("the main entry stays browser-safe", () => {
  it("only server entry points load the Server API", () => {
    const allowed = new Set(["server.ts", "app.ts", "server-client.ts"]);
    const offenders = sourceFiles(SRC)
      .filter((file) => !allowed.has(relative(SRC, file)))
      .filter((file) => {
        const source = readFileSync(file, "utf8");
        const statements = source.match(/(^|\n)\s*(import|export)\b[^;]*?server-client(\.js)?['"]|import\(\s*['"][^'"]*server-client/g) ?? [];
        return statements.some((statement) => !/\b(import|export)\s+type\b/.test(statement));
      })
      .map((file) => relative(SRC, file));
    expect(offenders).toEqual([]);
  });
});
