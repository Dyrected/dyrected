/**
 * What `dyrected doctor` found. `--json` prints a {@link DoctorReport}, so scripts and coding agents
 * read the same results a person does. Add fields freely; rename or remove one only with a new `version`.
 */

/**
 * - `error`: the app cannot run like this.
 * - `warning`: something will not work, or is unsafe. Fails `--ci`.
 * - `advice`: a better way to model content. Never fails `--ci`.
 * - `info`: worth knowing.
 * - `pass`: checked and fine.
 */
export type DoctorLevel = "error" | "warning" | "advice" | "info" | "pass";

export interface DoctorFinding {
  /** Stable name of the check that produced this, such as `secrets.local-missing`. */
  id: string;
  level: DoctorLevel;
  /** The part of the app it is about, such as `secrets` or `model`. */
  area: string;
  message: string;
  /** What to run or change. Always set on errors, warnings and advice. */
  fix?: string;
}

/** A check that could not run here, and what would let it run. */
export interface DoctorSkipped {
  id: string;
  reason: string;
}

export interface DoctorReport {
  version: 1;
  /** `false` when there is an error or a warning. */
  ok: boolean;
  counts: Record<DoctorLevel, number>;
  findings: DoctorFinding[];
  skipped: DoctorSkipped[];
}

export function buildReport(findings: DoctorFinding[], skipped: DoctorSkipped[] = []): DoctorReport {
  const counts: Record<DoctorLevel, number> = { error: 0, warning: 0, advice: 0, info: 0, pass: 0 };
  for (const finding of findings) counts[finding.level] += 1;
  return { version: 1, ok: counts.error === 0 && counts.warning === 0, counts, findings, skipped };
}
