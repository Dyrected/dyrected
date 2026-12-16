import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const packageJson = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
);

test("publishes a render-only entry for Server Components", () => {
  assert.deepEqual(packageJson.exports["./render"], {
    types: "./dist/render.d.ts",
    import: "./dist/render.js",
  });
});

test("keeps the stylesheet when bundlers drop unused side-effect-free modules", () => {
  assert.ok(Array.isArray(packageJson.sideEffects), "sideEffects must list the stylesheet");
  assert.ok(
    packageJson.sideEffects.some((pattern) => pattern.endsWith(".css")),
    "importing @dyrected/next/styles is a side effect and must not be tree-shaken away",
  );
});

test("the render entry imports no hooks, providers or server handler", async () => {
  const source = await readFile(new URL("../dist/render.js", import.meta.url), "utf8");
  // Only real `export ... from` statements, not the usage example in the doc comment.
  const specifiers = [...source.matchAll(/^export\s[^;]*?from\s*["']([^"']+)["']/gm)].map((match) => match[1]);

  assert.ok(specifiers.length > 0, "dist/render.js should re-export something");
  for (const specifier of specifiers) {
    assert.ok(
      specifier.startsWith("./components/") || specifier === "@dyrected/react/render",
      `unexpected import in the render entry: ${specifier}`,
    );
  }
});
