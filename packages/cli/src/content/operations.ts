/** Export, import and the comparison with `initialData`. None of them ever deletes content. */
import type { CollectionConfig, DyrectedConfig } from "@dyrected/core";
import { contentCollections, contentGlobals, holds, overlay, writable, type ContentFile, type Doc } from "./model.js";
import type { ContentSource } from "./source.js";

export async function exportContent(config: DyrectedConfig, source: ContentSource, only?: string[]): Promise<ContentFile> {
  const known = [...contentGlobals(config), ...contentCollections(config)].map((item) => item.slug);
  const unknown = (only ?? []).filter((slug) => !known.includes(slug));
  if (unknown.length > 0) {
    throw new Error(`Your config has no content called ${unknown.join(", ")}. --only takes: ${known.join(", ")}.`);
  }
  const wanted = (slug: string) => !only?.length || only.includes(slug);
  const file: ContentFile = { version: 1, exportedAt: new Date().toISOString(), globals: {}, collections: {} };
  for (const global of contentGlobals(config).filter((item) => wanted(item.slug))) {
    const data = await source.readGlobal(global.slug);
    if (data) file.globals[global.slug] = data;
  }
  for (const collection of contentCollections(config).filter((item) => wanted(item.slug))) {
    file.collections[collection.slug] = await source.readAll(collection.slug);
  }
  return file;
}

export type ImportStep =
  | { action: "update-global"; slug: string; data: Doc }
  | { action: "create"; slug: string; data: Doc }
  | { action: "update"; slug: string; id: string; data: Doc };

export function parseContentFile(value: unknown): ContentFile {
  const file = value as Partial<ContentFile> | null;
  if (!file || file.version !== 1 || typeof file.globals !== "object" || typeof file.collections !== "object") {
    throw new Error("This is not a content file. Make one with `dyrected content export`.");
  }
  return file as ContentFile;
}

/** What an import would change. Content that already matches is left out, so running it twice does nothing. */
export async function planImport(config: DyrectedConfig, source: ContentSource, file: ContentFile): Promise<ImportStep[]> {
  const globals = new Set(contentGlobals(config).map((global) => global.slug));
  const collections = new Set(contentCollections(config).map((collection) => collection.slug));
  const unknown = [
    ...Object.keys(file.globals).filter((slug) => !globals.has(slug)),
    ...Object.keys(file.collections).filter((slug) => !collections.has(slug)),
  ];
  if (unknown.length > 0) {
    throw new Error(`Your config has no content called ${unknown.join(", ")}. Remove it from the file, or add it to your config.`);
  }

  const steps: ImportStep[] = [];
  for (const [slug, raw] of Object.entries(file.globals)) {
    const data = writable(raw);
    delete data.id;
    const current = await source.readGlobal(slug);
    if (holds(current, data)) continue;
    // A `replace` global is overwritten whole, so fields the file does not name have to be sent along.
    const replaces = contentGlobals(config).find((global) => global.slug === slug)?.patchMode === "replace";
    const kept = replaces && current ? writable(current) : {};
    delete kept.id;
    steps.push({ action: "update-global", slug, data: { ...kept, ...data } });
  }
  for (const [slug, docs] of Object.entries(file.collections)) {
    const stored = new Map((await source.readAll(slug)).map((doc) => [String(doc.id), doc]));
    for (const raw of docs) {
      const data = writable(raw);
      const id = data.id === undefined ? undefined : String(data.id);
      const existing = id === undefined ? undefined : stored.get(id);
      if (!existing) {
        steps.push({ action: "create", slug, data });
        continue;
      }
      delete data.id;
      if (!holds(existing, data)) steps.push({ action: "update", slug, id: id!, data });
    }
  }
  return steps;
}

export function describeStep(step: ImportStep): string {
  if (step.action === "update-global") return `update  ${step.slug}: ${Object.keys(step.data).join(", ")}`;
  if (step.action === "update") return `update  ${step.slug}/${step.id}: ${Object.keys(step.data).join(", ")}`;
  return `create  ${step.slug}${step.data.id === undefined ? "" : `/${String(step.data.id)}`}`;
}

export async function applyImport(source: ContentSource, steps: ImportStep[], onStep?: (step: ImportStep) => void): Promise<void> {
  for (const step of steps) {
    try {
      if (step.action === "update-global") await source.writeGlobal(step.slug, step.data);
      else if (step.action === "update") await source.update(step.slug, step.id, step.data);
      else await source.create(step.slug, step.data);
    } catch (error: any) {
      throw new Error(`Stopped at "${describeStep(step)}": ${error.message} Changes before it were saved.`);
    }
    onStep?.(step);
  }
}

export interface Difference {
  /** `homepage.headline`, or `posts/hello.title`. */
  path: string;
  code: unknown;
  stored: unknown;
}

export interface DiffResult {
  differences: Difference[];
  /** The code's values for what differs, in the shape `content import` reads. */
  changes: ContentFile;
  /** Initial data that could not be compared, and why. */
  notCompared: string[];
}

function changedFields(code: Doc, stored: Doc): string[] {
  return Object.keys(code).filter((key) => key !== "id" && !holds(stored[key], code[key]));
}

/** The field that tells one initial row from another, if the collection has one. */
function rowKey(collection: CollectionConfig, rows: Doc[]): string | undefined {
  const candidates = [collection.initialDataKey, "id", "slug"].filter(Boolean) as string[];
  return candidates.find((key) => rows.every((row) => typeof row[key] === "string" || typeof row[key] === "number"));
}

/** Where the stored content no longer matches `initialData`, which only ever fills an empty global or collection. */
export async function diffContent(config: DyrectedConfig, source: ContentSource): Promise<DiffResult> {
  const result: DiffResult = {
    differences: [],
    changes: { version: 1, exportedAt: new Date().toISOString(), globals: {}, collections: {} },
    notCompared: [],
  };
  const record = (path: string, code: Doc, stored: Doc, fields: string[]) => {
    result.differences.push(...fields.map((field) => ({ path: `${path}.${field}`, code: code[field], stored: stored[field] })));
    return Object.fromEntries(fields.map((field) => [field, overlay(stored[field], code[field])]));
  };

  for (const global of contentGlobals(config)) {
    const code = global.initialData as Doc | undefined;
    if (!code) continue;
    const stored = await source.readGlobal(global.slug);
    if (!stored) {
      result.notCompared.push(`${global.slug}: nothing is stored yet, so it will be filled from code when first read.`);
      continue;
    }
    const fields = changedFields(code, stored);
    if (fields.length > 0) result.changes.globals[global.slug] = record(global.slug, code, stored, fields);
  }

  for (const collection of contentCollections(config)) {
    const rows = (collection.initialData ?? []) as Doc[];
    if (rows.length === 0) continue;
    const key = rowKey(collection, rows);
    if (!key) {
      result.notCompared.push(`${collection.slug}: its initial rows have no "slug" or "id" to match on. Set initialDataKey on it.`);
      continue;
    }
    const stored = new Map((await source.readAll(collection.slug)).map((doc) => [String(doc[key]), doc]));
    for (const row of rows) {
      const existing = stored.get(String(row[key]));
      if (!existing) {
        result.notCompared.push(`${collection.slug}/${String(row[key])}: not stored. It was deleted, renamed or never created.`);
        continue;
      }
      const fields = changedFields(row, existing);
      if (fields.length === 0) continue;
      const change = record(`${collection.slug}/${String(row[key])}`, row, existing, fields);
      (result.changes.collections[collection.slug] ??= []).push({ ...change, id: existing.id });
    }
  }
  return result;
}
