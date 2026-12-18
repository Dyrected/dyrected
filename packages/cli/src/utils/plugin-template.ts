/**
 * The files `dyrected plugin create` writes: a small working plugin in the recommended layout.
 *
 * Every plugin has the same three folders under `src/`, so the browser never receives server code:
 *
 * - `shared/` holds options and logic both sides use, with no React, Vue or Node.
 * - `server/` holds the plugin itself (`definePlugin`), tasks, hooks and anything that talks to the outside.
 * - `admin/` holds the screens the admin shows, written in React or Vue.
 */

/** How the plugin's admin screens are written. `none` is a plugin with no screens of its own. */
export type PluginAdminKind = "react" | "vue" | "none";

export interface PluginTemplateOptions {
  /** The plugin's name: kebab-case, and the prefix of everything it adds (`reviews` gives `reviews_entries`). */
  name: string;
  /** An npm scope such as `@acme`, for the package name. */
  scope?: string;
  admin: PluginAdminKind;
  /** The Dyrected version the plugin is written against, as `major.minor.patch`. */
  version: string;
}

/** What `dyrected plugin create` decided from the options, so the files and the next steps agree. */
export interface PluginNames {
  /** The npm package name, for example `@acme/dyrected-plugin-reviews`. */
  packageName: string;
  /** The factory apps call, for example `reviewsPlugin`. */
  exportName: string;
  /** The collection the plugin adds, for example `reviews_entries`. */
  collection: string;
  /** The label of the collection, for example `Review`. */
  singular: string;
}

const NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

/** @throws when the name is not kebab-case, which is the form Dyrected requires for a plugin's namespace. */
export function assertPluginName(name: string): void {
  if (!NAME.test(name)) {
    throw new Error(`"${name}" is not a valid plugin name. Use lowercase letters, numbers and single hyphens, starting with a letter, for example "reviews" or "audit-log".`);
  }
}

const camel = (name: string) => name.replace(/-([a-z0-9])/g, (_match, char: string) => char.toUpperCase());
const title = (name: string) => name.split("-").map((word) => word[0]!.toUpperCase() + word.slice(1)).join(" ");

export function pluginNames({ name, scope }: Pick<PluginTemplateOptions, "name" | "scope">): PluginNames {
  assertPluginName(name);
  if (scope !== undefined && !/^@[a-z0-9][a-z0-9-]*$/.test(scope)) throw new Error(`"${scope}" is not a valid npm scope. Write it like "@acme".`);
  return {
    packageName: `${scope ? `${scope}/` : ""}dyrected-plugin-${name}`,
    exportName: `${camel(name)}Plugin`,
    collection: `${name}_entries`,
    singular: title(name),
  };
}

/** `^2.28.0` for a version like `2.28.0`, so the plugin works with the version that made it and every later one. */
const caret = (version: string) => `^${version.split("-")[0]}`;

function packageJson(options: PluginTemplateOptions, names: PluginNames): string {
  const { admin, version } = options;
  const range = caret(version);
  const hasAdmin = admin !== "none";
  const external = ["react", "react-dom", "@dyrected/react", "@dyrected/admin", "@dyrected/core"].map((entry) => `--external ${entry}`).join(" ");

  const scripts: Record<string, string> =
    admin === "vue"
      ? {
          // The server entry and the types are built by tsup. The admin entry has `.vue` files, so Vite builds it.
          build: `tsup --clean --entry.index src/server/index.ts --format esm --dts ${external} && vite build && tsup --entry.admin src/admin/index.ts --format esm --dts-only ${external}`,
          dev: "vite build --watch",
        }
      : {
          build: `tsup --clean --entry.index src/server/index.ts${hasAdmin ? " --entry.admin src/admin/index.tsx" : ""} --format esm --dts ${external}`,
          dev: `tsup --entry.index src/server/index.ts${hasAdmin ? " --entry.admin src/admin/index.tsx" : ""} --format esm --dts --watch ${external}`,
        };
  scripts.test = "vitest run";
  scripts.typecheck = "tsc --noEmit";

  const peers: Record<string, string> = { "@dyrected/core": range };
  const dev: Record<string, string> = { "@dyrected/core": range, tsup: "^8.5.0", typescript: "^5.4.0", vitest: "^3.2.0" };
  if (hasAdmin) {
    peers["@dyrected/react"] = range;
    peers.react = "^18.0.0 || ^19.0.0";
    dev["@dyrected/react"] = range;
    dev.react = "^19.0.0";
    dev["@types/react"] = "^19.0.0";
  }
  if (admin === "vue") {
    // The bridge turns each Vue component into a React one. The admin's own copy of its contexts has to be the
    // one the plugin uses, so `@dyrected/admin` stays the app's, and Vue and the bridge are bundled in.
    peers["@dyrected/admin"] = range;
    peers["react-dom"] = "^18.0.0 || ^19.0.0";
    dev["@dyrected/admin"] = range;
    dev["@dyrected/vue"] = range;
    dev["@vitejs/plugin-vue"] = "^6.0.0";
    dev.vite = "^7.0.0";
    dev.vue = "^3.5.0";
    dev["react-dom"] = "^19.0.0";
  }

  const exports: Record<string, unknown> = { ".": { types: "./dist/index.d.ts", import: "./dist/index.js" } };
  if (hasAdmin) exports["./admin"] = { types: "./dist/admin.d.ts", import: "./dist/admin.js" };

  return `${JSON.stringify(
    {
      name: names.packageName,
      version: "0.1.0",
      description: `A Dyrected plugin: ${title(options.name)}.`,
      type: "module",
      main: "./dist/index.js",
      types: "./dist/index.d.ts",
      exports,
      files: ["dist"],
      keywords: ["dyrected-plugin"],
      dyrected: { plugin: true, pluginApi: 1, export: names.exportName, core: range },
      scripts,
      peerDependencies: peers,
      devDependencies: Object.fromEntries(Object.entries(dev).sort(([a], [b]) => a.localeCompare(b))),
    },
    null,
    2,
  )}\n`;
}

const tsconfig = (admin: PluginAdminKind) =>
  `${JSON.stringify(
    {
      compilerOptions: {
        target: "ES2022",
        module: "ESNext",
        // "bundler" lets TypeScript read the admin components' types, which is what makes them typed and not "any".
        moduleResolution: "bundler",
        strict: true,
        skipLibCheck: true,
        noEmit: true,
        ...(admin === "none" ? {} : { jsx: "react-jsx" }),
      },
      include: ["src/**/*", "test/**/*"],
    },
    null,
    2,
  )}\n`;

/** A Vue plugin's tests load `.vue` files, so they need the same plugin the build uses. */
const vitestConfig = (admin: PluginAdminKind) =>
  admin === "vue"
    ? `import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vitest/config";

export default defineConfig({ plugins: [vue()], test: { include: ["test/**/*.test.{ts,tsx}"], environment: "node", testTimeout: 30_000 } });
`
    : `import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["test/**/*.test.{ts,tsx}"], environment: "node", testTimeout: 30_000 } });
`;

function sharedTypes(names: PluginNames): string {
  return `/** What an app can give the plugin. Both the server and the admin read it, so it lives in shared/. */
export interface ${names.exportName.replace(/^./, (char) => char.toUpperCase())}Options {
  /** Hold new entries back until someone approves them. */
  requireApproval?: boolean;
}

/** The collection this plugin adds. Everything a plugin adds starts with its name, so two plugins cannot clash. */
export const COLLECTION = "${names.collection}";
`;
}

function server(options: PluginTemplateOptions, names: PluginNames): string {
  const optionsType = `${names.exportName.replace(/^./, (char) => char.toUpperCase())}Options`;
  const hasAdmin = options.admin !== "none";
  return `import { definePlugin } from "@dyrected/core";
import { COLLECTION, type ${optionsType} } from "../shared/types.js";

/**
 * ${title(options.name)}. Add it to an app with \`plugins: [${names.exportName}()]\`.
 *
 * This file runs on the server, so it may use Node, the network and the server client. It must not import React
 * or anything from \`admin/\`; \`npm test\` fails if it does.
 */
export const ${names.exportName} = definePlugin<${optionsType}>((options) => ({
  name: "${options.name}",
  pluginApi: 1,
  optionsSchema: [{ name: "requireApproval", type: "boolean", label: "Hold new entries until approved" }],
${hasAdmin ? `  // The package's \`./admin\` export. Nuxt apps import it for you, and Next.js and React apps add one line.\n  adminEntry: "${names.packageName}/admin",\n` : ""}  config: (config, ctx) =>
    ctx.compose(
      config,
      ctx.addCollection({
        slug: COLLECTION,
        labels: { singular: "${names.singular}", plural: "${names.singular} entries" },
        // Say who may do what. Without \`access\`, a collection takes the app's default, which may be open.
        access: { read: "user != null", create: "user != null", update: "user != null", delete: "user != null" },
        fields: [
          { name: "title", type: "text", label: "Title", required: true },
          { name: "approved", type: "boolean", label: "Approved", defaultValue: !options.requireApproval },
        ],
      }),${hasAdmin ? `\n      ctx.addPage({ slug: "${options.name}-dashboard", label: "${names.singular}", component: "${options.name}.dashboard" }),` : ""}
    ),
}));
`;
}

function adminReact(options: PluginTemplateOptions, names: PluginNames): string {
  return `import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@dyrected/react";
import type { AdminComponents } from "@dyrected/react";

/**
 * The page the plugin adds to the admin. This file runs in the browser, so it must not import Node or anything
 * from \`server/\`. Build screens from the admin's own components and they match the admin with no CSS of yours.
 */
function Dashboard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>${names.singular}</CardTitle>
        <CardDescription>Entries live in the ${names.collection} collection.</CardDescription>
      </CardHeader>
      <CardContent>
        <p>Your screen goes here.</p>
      </CardContent>
    </Card>
  );
}

// Every key starts with the plugin's name, so a screen of yours can never replace another plugin's.
export default {
  pages: { "${options.name}.dashboard": Dashboard },
} satisfies AdminComponents;
`;
}

function adminVue(options: PluginTemplateOptions): string {
  return `import { wrapComponents } from "@dyrected/vue/bridge";
import Dashboard from "./Dashboard.vue";

/**
 * The admin runs on React, and the bridge makes each Vue component render inside it, so the apps that install
 * this plugin need no Vue setup. This file runs in the browser, so it must not import Node or \`server/\`.
 */
export default wrapComponents({
  pages: { "${options.name}.dashboard": Dashboard },
});
`;
}

function dashboardVue(names: PluginNames): string {
  return `<script setup lang="ts">
// The admin's own components are React, so a Vue screen styles itself with the admin's theme variables.
// Write styles inline, as below. A <style> block is built into a separate CSS file, and the admin does not load it.
const card = {
  background: "hsl(var(--card))",
  color: "hsl(var(--card-foreground))",
  border: "1px solid hsl(var(--border))",
  borderRadius: "var(--radius)",
  padding: "1.25rem",
};
</script>

<template>
  <section :style="card">
    <h2 style="margin: 0 0 0.5rem; font-size: 1rem; font-weight: 600">${names.singular}</h2>
    <p style="margin: 0; font-size: 0.875rem; color: hsl(var(--muted-foreground))">
      Entries live in the ${names.collection} collection. Your screen goes here.
    </p>
  </section>
</template>
`;
}

const vueShim = `declare module "*.vue" {
  import type { Component } from "vue";
  const component: Component;
  export default component;
}
`;

/**
 * Vite builds the admin entry, because it has \`.vue\` files. Vue and the bridge are bundled into it, so apps need
 * no Vue setup. React and the admin's own packages stay the app's, so the plugin shares its copy of them.
 */
const viteConfig = `import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [vue()],
  define: { "process.env.NODE_ENV": '"production"' },
  build: {
    lib: { entry: { admin: "src/admin/index.ts" }, formats: ["es"], fileName: () => "admin.js" },
    outDir: "dist",
    // The server build wrote dist/ first, so keep it.
    emptyOutDir: false,
    rollupOptions: { external: [/^react(\\/.*)?$/, /^react-dom(\\/.*)?$/, /^@dyrected\\/(react|admin|core)(\\/.*)?$/] },
  },
});
`;

function layoutTest(): string {
  return `import { describe, it } from "vitest";
import { testPluginLayout } from "@dyrected/core/testing";

/**
 * \`src/\` is three folders with one-way rules, so the browser never receives server code and the server never
 * loads React. \`shared/\` imports only itself, \`server/\` imports \`shared/\` and itself, and \`admin/\` imports
 * \`shared/\` and itself. A file that breaks a rule fails here, with the line to fix.
 */
describe("the plugin's folders", () => {
  it("follow the layout rules", () => {
    testPluginLayout(new URL("../src", import.meta.url).pathname);
  });
});
`;
}

function pluginTest(options: PluginTemplateOptions, names: PluginNames): string {
  const hasAdmin = options.admin !== "none";
  return `import { describe, expect, it } from "vitest";
import { testPlugin${hasAdmin ? ", testPluginAdmin" : ""} } from "@dyrected/core/testing";
import { ${names.exportName} } from "../src/server/index.js";

describe("${names.exportName}", () => {
  it("follows the plugin contract and adds its collection", () => {
    const { config, diagnostics } = testPlugin(() => ${names.exportName}({ requireApproval: true }));

    expect(config.collections.map((collection) => collection.slug)).toContain("${names.collection}");
    expect(diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
  });

  it("holds new entries back only when asked", () => {
    const approved = (requireApproval: boolean) => {
      const { config } = testPlugin(() => ${names.exportName}({ requireApproval }));
      const collection = config.collections.find((entry) => entry.slug === "${names.collection}")!;
      return collection.fields.find((field) => field.name === "approved")!.defaultValue;
    };
    expect(approved(true)).toBe(false);
    expect(approved(false)).toBe(true);
  });
${
  hasAdmin
    ? `
  it("registers every screen its config uses", async () => {
    await testPluginAdmin(() => ${names.exportName}(), { admin: () => import("../src/admin/index.js") });
  });
`
    : ""
}});
`;
}

function readme(options: PluginTemplateOptions, names: PluginNames): string {
  return `# ${names.packageName}

${title(options.name)}, a plugin for [Dyrected](https://dyrected.com).

## Use it

\`\`\`ts
// dyrected.config.ts
import { ${names.exportName} } from "${names.packageName}";

export default defineConfig({
  // ...
  plugins: [${names.exportName}({ requireApproval: true })],
});
\`\`\`

It adds the \`${names.collection}\` collection${options.admin === "none" ? "" : " and a page to the admin"}.${
    options.admin === "none"
      ? ""
      : `

Nuxt apps pick the admin page up from the config. In a Next.js or React app, add one line where you render the admin:

\`\`\`tsx
import ${camel(options.name)}Admin from "${names.packageName}/admin";

<AdminUI components={mergeAdminComponents(${camel(options.name)}Admin, myComponents)} />
\`\`\``
  }

## Where things are

| Folder | What goes in it | May import |
|---|---|---|
| \`src/shared/\` | Options, types and logic both sides use. | Only \`shared/\`. No React, Vue or Node. |
| \`src/server/\` | The plugin itself (\`definePlugin\`), tasks, hooks, calls to other services. | \`shared/\`, \`server/\`, Node. No React. |
| \`src/admin/\` | The screens the admin shows${options.admin === "vue" ? ", written in Vue" : ""}. | \`shared/\`, \`admin/\`. No Node. |

\`npm test\` fails if a file breaks these rules, and says which line to fix.

## Develop

\`\`\`bash
npm run build   # build dist/
npm test        # contract, layout${options.admin === "none" ? "" : " and admin"} tests
\`\`\`

Removing a plugin from \`plugins\` does not delete its data. Say so in your own docs, along with which collections the plugin creates.
`;
}

const gitignore = `node_modules
dist
`;

/**
 * Every file of a new plugin, as `path → contents`, with paths relative to the plugin's folder.
 *
 * @throws when the name or scope is not valid.
 */
export function pluginFiles(options: PluginTemplateOptions): Record<string, string> {
  const names = pluginNames(options);
  const files: Record<string, string> = {
    "package.json": packageJson(options, names),
    "tsconfig.json": tsconfig(options.admin),
    "vitest.config.ts": vitestConfig(options.admin),
    ".gitignore": gitignore,
    "README.md": readme(options, names),
    "src/shared/types.ts": sharedTypes(names),
    "src/server/index.ts": server(options, names),
    "test/layout.test.ts": layoutTest(),
    "test/plugin.test.ts": pluginTest(options, names),
  };
  if (options.admin === "react") files["src/admin/index.tsx"] = adminReact(options, names);
  if (options.admin === "vue") {
    files["src/admin/index.ts"] = adminVue(options);
    files["src/admin/Dashboard.vue"] = dashboardVue(names);
    files["src/admin/vue-shim.d.ts"] = vueShim;
    files["vite.config.ts"] = viteConfig;
  }
  return files;
}
