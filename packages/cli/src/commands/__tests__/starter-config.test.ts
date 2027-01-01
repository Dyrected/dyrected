import { describe, expect, it } from "vitest";
import ts from "typescript";
import { buildDyrectedConfig } from "../init.js";
import { buildEnvTemplate } from "../../utils/config-templates.js";

const selfHostedConfig = (examples = true) =>
  buildDyrectedConfig({
    backend: "self-hosted",
    examples,
    dbImport: "import { postgresAdapter } from '@dyrected/db-postgres'",
    dbConfig: "postgresAdapter({ url: process.env.DATABASE_URL! })",
    storageImport: "import { localStorage } from '@dyrected/storage-local'",
    storageConfig: "localStorage({ uploadDir: './public/uploads', staticUrlPrefix: '/uploads' })",
  });

/** Returns the source of one `defineCollection` / `defineGlobal` call. */
function block(source: string, name: string): string {
  const start = source.indexOf(`const ${name} = define`);
  expect(start, `${name} is declared`).toBeGreaterThan(-1);
  const end = source.indexOf("\n})\n", start);
  return source.slice(start, end);
}

describe("starter config", () => {
  it("adds only accounts and media unless example content is asked for", () => {
    const source = selfHostedConfig(false);
    const result = ts.transpileModule(source, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022 } });

    expect(result.diagnostics ?? []).toEqual([]);
    expect(source).toContain("collections: [Admins, Media],");
    expect(source).toContain("globals: [],");
    expect(source).not.toMatch(/Pages|Posts|Navigation|defineGlobal/);
  });

  it("is valid TypeScript", () => {
    const result = ts.transpileModule(selfHostedConfig(), {
      reportDiagnostics: true,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    });

    expect(result.diagnostics ?? []).toEqual([]);
  });

  it("writes an access block on every collection and global", () => {
    const source = selfHostedConfig();

    for (const name of ["Admins", "Media", "Pages", "Posts", "Navigation", "Settings"]) {
      expect(block(source, name), name).toMatch(/access\s*[:,]/);
    }
  });

  it("keeps accounts private to administrators and limits who can set a role", () => {
    const admins = block(selfHostedConfig(), "Admins");

    for (const operation of ["read", "create", "update", "delete"]) {
      expect(admins).toContain(`${operation}: "'admin' in user.roles"`);
    }
    expect(admins).toContain("defaultValue: 'editor'");
    expect(admins).not.toContain("defaultValue: 'admin'");
    // The roles field carries its own create/update rules.
    expect(admins).toMatch(/name: 'roles'[\s\S]*access: \{[\s\S]*create: "'admin' in user.roles"[\s\S]*update: "'admin' in user.roles"/);
  });

  it("lets the public read content but only signed-in users change it", () => {
    const source = selfHostedConfig();

    expect(source).toMatch(/const publicRead = \{\s*read: true,\s*create: 'user != null',\s*update: 'user != null',\s*delete: 'user != null',\s*\}/);
    for (const name of ["Media", "Pages", "Posts"]) {
      expect(block(source, name), name).toContain("access: publicRead");
    }
    for (const name of ["Navigation", "Settings"]) {
      expect(block(source, name), name).toContain("access: { read: true, update: 'user != null' }");
    }
  });
});

describe("self-hosted .env template", () => {
  const forbidden = ["cloud.dyrected.com", "ENCRYPTION_KEY", "DYRECTED_PROJECT_ID", "DYRECTED_SITE_ID", "DYRECTED_API_KEY", "local-dev"];

  it("lists only variables a self-hosted project reads (Next)", () => {
    const env = buildEnvTemplate("next", "self-hosted", "postgres", "cloudinary");

    for (const name of forbidden) expect(env, name).not.toContain(name);
    expect(env).toContain("DATABASE_URL=postgres://");
    expect(env).toContain("DYRECTED_JWT_SECRET=");
    expect(env).toContain("CLOUDINARY_CLOUD_NAME=");
    expect(env).toMatch(/^# DYRECTED_SETUP_TOKEN=$/m);
    expect(env).toMatch(/^# DYRECTED_ADMIN_URL=/m);
  });

  it("points Next at the API mount path, which Next does not add itself", () => {
    const env = buildEnvTemplate("next", "self-hosted", "postgres", "local");

    expect(env).toContain("NEXT_PUBLIC_DYRECTED_URL=http://localhost:3000/dyrected\n");
  });

  it("gives Nuxt the origin only, because the Nuxt module adds the mount path", () => {
    const env = buildEnvTemplate("nuxt", "self-hosted", "postgres", "local");

    expect(env).toContain("NUXT_PUBLIC_DYRECTED_URL=http://localhost:3000\n");
    for (const name of forbidden) expect(env, name).not.toContain(name);
  });

  it("leaves the Cloud template pointing at Cloud", () => {
    const env = buildEnvTemplate("next", "cloud", "postgres", "local");

    expect(env).toContain("DYRECTED_URL=https://cloud.dyrected.com");
    expect(env).toContain("DYRECTED_PROJECT_ID=");
  });
});
