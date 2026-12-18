import fs from "fs-extra";
import path from "path";
import type { PluginOptionField } from "@dyrected/core";

/** What a plugin package says about itself in `package.json` under `dyrected`. */
export interface PluginPackageInfo {
  name: string;
  /** Name of the export that creates the plugin, for example `notificationsPlugin`. */
  exportName: string;
}

/**
 * Reads the installed package's `package.json`, looking in `node_modules` here and above.
 * @throws when the package is not installed or does not declare itself a Dyrected plugin.
 */
export async function readPluginPackage(cwd: string, name: string): Promise<PluginPackageInfo> {
  let dir = cwd;
  for (;;) {
    const file = path.join(dir, "node_modules", name, "package.json");
    if (await fs.pathExists(file)) {
      const pkg = await fs.readJson(file);
      const meta = pkg.dyrected;
      if (!meta?.plugin) throw new Error(`${name} is installed but is not a Dyrected plugin (its package.json has no \`dyrected.plugin\`).`);
      if (typeof meta.export !== "string") {
        throw new Error(`${name} does not name its plugin export (\`dyrected.export\` in its package.json), so it cannot be added automatically.`);
      }
      return { name, exportName: meta.export };
    }
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error(`${name} is not installed. Run without --no-install, or install it first.`);
    dir = parent;
  }
}

/** A starting value for each option the plugin needs, so the config loads and the editor shows what to fill in. */
export function optionsStub(schema: PluginOptionField[] | undefined): string {
  const fields = (schema ?? []).filter((field) => field.type !== "row") as Array<PluginOptionField & { name: string }>;
  const required = fields.filter((field) => (field as any).required && (field as any).defaultValue === undefined);
  const optional = fields.filter((field) => !required.includes(field));

  const value = (field: any): string => {
    if (field.secret) return `process.env.${field.name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase()}!`;
    switch (field.type) {
      case "email":
        return `"you@example.com"`;
      case "url":
        return `"https://example.com"`;
      case "number":
        return "0";
      case "boolean":
        return "false";
      case "select":
      case "radio": {
        const first = field.options?.[0];
        return JSON.stringify(typeof first === "string" ? first : first?.value ?? "");
      }
      case "array":
      case "multiSelect":
        return "[]";
      case "object":
        return "{}";
      default:
        return `"TODO"`;
    }
  };

  const lines = [
    ...required.map((field) => `${field.name}: ${value(field)},`),
    ...optional.map((field) => `// ${field.name}: ${field.type}`),
  ];
  return lines.length === 0 ? "" : `{\n${lines.map((line) => `      ${line}`).join("\n")}\n    }`;
}

/** Index of the bracket that closes the one at `open`, ignoring strings and comments. */
function closingBracket(text: string, open: number): number {
  const pairs: Record<string, string> = { "[": "]", "{": "}", "(": ")" };
  let depth = 0;
  let quote = "";
  for (let i = open; i < text.length; i++) {
    const char = text[i]!;
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "/" && text[i + 1] === "/") i = text.indexOf("\n", i) - 1 < 0 ? text.length : text.indexOf("\n", i) - 1;
    else if (char === "/" && text[i + 1] === "*") i = text.indexOf("*/", i) + 1;
    else if (char === '"' || char === "'" || char === "`") quote = char;
    else if (char in pairs) depth++;
    else if (char === "]" || char === "}" || char === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export type PatchResult = { content: string; changed: boolean } | { error: string };

/**
 * Adds the plugin's import and a call to it in the `plugins` array of `defineConfig({...})`, creating
 * the array when there is none. Running it twice changes nothing.
 */
export function addPluginToConfig(
  content: string,
  plugin: { packageName: string; exportName: string; options: string },
): PatchResult {
  const { packageName, exportName, options } = plugin;
  if (new RegExp(`\\b${exportName}\\s*\\(`).test(content)) return { content, changed: false };

  const call = `${exportName}(${options})`;
  let next = content;

  const array = /\bplugins\s*:\s*\[/.exec(next);
  if (array) {
    const open = array.index + array[0].length - 1;
    const close = closingBracket(next, open);
    if (close === -1) return { error: "Could not read the `plugins` array." };
    const inner = next.slice(open + 1, close);
    const separator = inner.trim() === "" ? "" : inner.trimEnd().endsWith(",") ? "" : ",";
    const head = next.slice(0, open + 1) + inner.trimEnd() + separator;
    next = `${head}\n    ${call},\n  ${next.slice(close)}`;
  } else {
    const define = /defineConfig\s*(?:<[^>]*>)?\s*\(\s*\{/.exec(next);
    if (!define) return { error: "Could not find `defineConfig({` to add `plugins` to." };
    const open = define.index + define[0].length;
    next = `${next.slice(0, open)}\n  plugins: [\n    ${call},\n  ],${next.slice(open)}`;
  }

  const importLine = `import { ${exportName} } from "${packageName}";\n`;
  const imports = [...next.matchAll(/^import[^;]*;?\s*$/gm)];
  const last = imports[imports.length - 1];
  next = last ? `${next.slice(0, last.index! + last[0].length)}\n${importLine.trimEnd()}${next.slice(last.index! + last[0].length)}` : importLine + next;
  return { content: next, changed: true };
}

/** What to tell the app to add so the plugin's admin components appear. */
export function adminInstructions(framework: string | undefined, adminEntry: string | undefined, exportName: string): string[] {
  if (!adminEntry) return [];
  if (framework === "nuxt") return ["Its admin components are imported for you."];
  const name = `${exportName.replace(/Plugin$/, "")}Admin`;
  return [
    "Add its admin components where you render <DyrectedAdmin>:",
    `  import ${name} from "${adminEntry}";`,
    `  <DyrectedAdmin components={mergeAdminComponents(${name}, myComponents)} />`,
  ];
}
