import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The plugin is three folders with one-way rules, so the browser never receives server code and the server
 * never loads React:
 *
 *   shared/  pure logic and types. Imports only shared/.
 *   server/  runs in Node, an edge runtime or an isolate. Imports shared/ and server/.
 *   admin/   runs in the browser. Imports shared/ and admin/.
 *
 * A file that breaks a rule fails here, with the line to fix.
 */
const SRC = path.resolve(import.meta.dirname, "../src");

const AREAS = ["shared", "server", "admin"] as const;
type Area = (typeof AREAS)[number];

/** What each area may import from inside the package. */
const MAY_IMPORT: Record<Area, Area[]> = { shared: ["shared"], server: ["shared", "server"], admin: ["shared", "admin"] };

/** Packages an area must not import, because they only exist (or only make sense) on the other side. */
const FORBIDDEN_PACKAGES: Record<Area, RegExp> = {
  shared: /^(react|react-dom|@dyrected\/react|@dyrected\/admin|node:.*)$/,
  server: /^(react|react-dom|react\/.*|@dyrected\/react|@dyrected\/admin|@dyrected\/vue.*)$/,
  admin: /^(node:.*|fs|path|crypto|@dyrected\/core\/server)$/,
};

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? filesIn(full) : /\.tsx?$/.test(name) ? [full] : [];
  });
}

/** The source with the text of template strings blanked out, so a code sample in a guide is not read as an import. */
function withoutTemplates(source: string): string {
  let inside = false;
  let out = "";
  for (let index = 0; index < source.length; index++) {
    const char = source[index]!;
    if (char === "\\" && inside) {
      out += "  ";
      index++;
    } else if (char === "`") {
      inside = !inside;
      out += char;
    } else {
      out += inside && char !== "\n" ? " " : char;
    }
  }
  return out;
}

/** Every module a source imports, re-exports or loads on demand, with the line it is on. */
function importsIn(source: string): Array<{ specifier: string; line: number; typeOnly: boolean }> {
  const found: Array<{ specifier: string; line: number; typeOnly: boolean }> = [];
  withoutTemplates(source)
    .split("\n")
    .forEach((text, index) => {
      for (const match of text.matchAll(/(?:^\s*(?:import|export)\b[^"']*?from\s*|\bimport\s*\(\s*|^\s*import\s+)["']([^"']+)["']/g)) {
        found.push({ specifier: match[1]!, line: index + 1, typeOnly: /^\s*(import|export)\s+type\b/.test(text) });
      }
    });
  return found;
}

describe("the plugin's folders", () => {
  for (const area of AREAS) {
    it(`${area}/ imports only what it is allowed to`, () => {
      const problems: string[] = [];
      for (const file of filesIn(path.join(SRC, area))) {
        for (const { specifier, line, typeOnly } of importsIn(readFileSync(file, "utf8"))) {
          const where = `${path.relative(SRC, file)}:${line}`;
          if (specifier.startsWith(".")) {
            const target = path.relative(SRC, path.resolve(path.dirname(file), specifier)).split(path.sep)[0] as Area;
            if (!AREAS.includes(target)) problems.push(`${where} reaches outside the area folders: ${specifier}`);
            else if (!MAY_IMPORT[area].includes(target)) problems.push(`${where} ${area}/ must not import ${target}/ (${specifier})`);
          } else if (FORBIDDEN_PACKAGES[area].test(specifier) && !(typeOnly && area === "shared" && specifier.startsWith("@dyrected/"))) {
            problems.push(`${where} ${area}/ must not import "${specifier}"`);
          }
        }
      }
      expect(problems).toEqual([]);
    });
  }

  it("keeps nothing but the three folders in src/", () => {
    expect(readdirSync(SRC).sort()).toEqual([...AREAS].sort());
  });

  it("reads imports, re-exports and lazy loads, and ignores code samples inside template strings", () => {
    // The check itself is worth a test, so a broken pattern cannot quietly pass everything.
    const sample = 'import { Page } from "../admin/index.js";\nexport * from "../shared/rules.js";\nconst lazy = () => import("react");\nconst sample = `\nimport x from "../../nope";\n`;';
    expect(importsIn(sample).map((entry) => entry.specifier)).toEqual(["../admin/index.js", "../shared/rules.js", "react"]);
  });
});
