// Writes @dyrected/core's package.json version into src/version.ts.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../packages/core/", import.meta.url);
const { version } = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
const file = new URL("src/version.ts", root);
const source = readFileSync(file, "utf8");
writeFileSync(file, source.replace(/CORE_VERSION = "[^"]*"/, `CORE_VERSION = "${version}"`));
