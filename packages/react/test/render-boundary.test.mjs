import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

/**
 * `@dyrected/react/render` is meant to be imported from React Server Components.
 * A bundler follows its imports, treating any module that starts with
 * `"use client"` as a boundary it does not evaluate on the server. So the
 * modules reachable from the entry *without crossing that boundary* must never
 * use client-only React APIs, and must never reach the admin toolkit.
 */
const dist = resolve(dirname(fileURLToPath(import.meta.url)), "../dist");

const CLIENT_ONLY_REACT_APIS = [
  "useState",
  "useEffect",
  "useLayoutEffect",
  "useReducer",
  "useRef",
  "useMemo",
  "useCallback",
  "useContext",
  "useSyncExternalStore",
  "useTransition",
  "createContext",
];

const DISALLOWED_PACKAGES = ["@dyrected/admin"];

const isClientModule = (source) => /^\s*(?:\/\*[\s\S]*?\*\/\s*)?["']use client["']/.test(source);

/** Relative specifiers (`./x.js`) and bare package specifiers an ES module imports. */
function importsOf(source) {
  const specifiers = [];
  const pattern = /(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']/g;
  for (const match of source.matchAll(pattern)) specifiers.push(match[1] ?? match[2]);
  return specifiers;
}

function walkServerGraph(entry) {
  const seen = new Map();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    const source = readFileSync(file, "utf8");
    if (isClientModule(source)) {
      // Boundary: the bundler swaps this module for a client reference.
      seen.set(file, { source, client: true, specifiers: [] });
      continue;
    }
    const specifiers = importsOf(source);
    seen.set(file, { source, client: false, specifiers });
    for (const specifier of specifiers) {
      if (!specifier.startsWith(".")) continue;
      const target = resolve(dirname(file), specifier);
      const withExt = existsSync(target) ? target : `${target}.js`;
      if (existsSync(withExt)) queue.push(withExt);
    }
  }
  return seen;
}

test("the render entry is built", () => {
  assert.ok(existsSync(resolve(dist, "render.js")), "run `pnpm build` first");
  assert.ok(existsSync(resolve(dist, "render.d.ts")));
});

test("the render entry never reaches the admin toolkit or client-only React APIs", () => {
  const graph = walkServerGraph(resolve(dist, "render.js"));
  const problems = [];

  for (const [file, info] of graph) {
    if (info.client) continue;
    const name = file.slice(dist.length + 1);

    for (const specifier of info.specifiers) {
      if (DISALLOWED_PACKAGES.some((pkg) => specifier === pkg || specifier.startsWith(`${pkg}/`))) {
        problems.push(`${name} imports ${specifier}`);
      }
    }

    const reactImports = [...info.source.matchAll(/import\s*(?:[^'"]*?)from\s*["']react["']/g)].map((m) => m[0]);
    for (const statement of reactImports) {
      for (const api of CLIENT_ONLY_REACT_APIS) {
        if (new RegExp(`\\b${api}\\b`).test(statement)) problems.push(`${name} imports ${api} from react`);
      }
    }
    for (const api of CLIENT_ONLY_REACT_APIS) {
      if (new RegExp(`\\bReact\\.${api}\\b`).test(info.source)) problems.push(`${name} uses React.${api}`);
    }
  }

  assert.deepEqual(problems, []);
});

test("every hook and provider is a client module", () => {
  const clientFiles = [
    "hooks/useLivePreview.js",
    "hooks/useDyrected.js",
    "hooks/useDyPath.js",
    "hooks/useAdminSchemas.js",
    "hooks/useMediaUpload.js",
    "hooks/useMediaLibrary.js",
    "hooks/useMediaURL.js",
    "hooks/useAddMediaFromUrl.js",
    "hooks/useTrash.js",
    "providers/DyrectedProvider.js",
    "providers/DyPathProvider.js",
    "components/DyrectedAdmin.js",
  ];
  const missing = clientFiles.filter((file) => !isClientModule(readFileSync(resolve(dist, file), "utf8")));
  assert.deepEqual(missing, []);
});

test("the render entry still reaches the providers it needs, through a client boundary", () => {
  const graph = walkServerGraph(resolve(dist, "render.js"));
  const boundaries = [...graph].filter(([, info]) => info.client).map(([file]) => file.slice(dist.length + 1));
  assert.ok(boundaries.includes("providers/DyPathProvider.js"), `boundaries: ${boundaries.join(", ")}`);
});
