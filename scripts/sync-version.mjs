// Writes @dyrected/core's package.json version into src/version.ts and into the
// skill's VERSION file, and advances LICENSE.md's BSL Change Date to 4 years
// from today (UTC), so a release does not leave any of them behind.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../packages/core/", import.meta.url);
const { version } = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
const file = new URL("src/version.ts", root);
const source = readFileSync(file, "utf8");
writeFileSync(file, source.replace(/CORE_VERSION = "[^"]*"/, `CORE_VERSION = "${version}"`));
writeFileSync(new URL("../skills/dyrected/VERSION", import.meta.url), `${version}\n`);

function computeChangeDate(now = new Date()) {
  const year = now.getUTCFullYear() + 4;
  const month = now.getUTCMonth() + 1;
  const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(now.getUTCDate(), maxDay);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const licenseFile = new URL("../LICENSE.md", import.meta.url);
const licenseSource = readFileSync(licenseFile, "utf8");
const changeDatePattern = /^Change Date: \d{4}-\d{2}-\d{2}$/m;
if (!changeDatePattern.test(licenseSource)) {
  throw new Error('LICENSE.md is missing a "Change Date: YYYY-MM-DD" line.');
}
const nextChangeDate = computeChangeDate();
writeFileSync(licenseFile, licenseSource.replace(changeDatePattern, `Change Date: ${nextChangeDate}`));
