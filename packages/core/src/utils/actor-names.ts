import type { BaseDocument, DyrectedConfig } from "../types/index.js";

/**
 * What to call the people named in a document's history: their name, or their email when they have none.
 *
 * Reads the auth collections directly. Someone allowed to see a document's history may see who made it, even
 * without read access to user records, and nothing else about those records is returned.
 */
export async function resolveActorNames(config: DyrectedConfig, ids: unknown[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const wanted = Array.from(new Set(ids.filter((id): id is string => typeof id === "string" && id.length > 0)));
  if (!config.db || wanted.length === 0) return names;

  for (const collection of config.collections.filter((item) => item.auth)) {
    const titleField = collection.admin?.useAsTitle;
    const result = await config.db.find({ collection: collection.slug, where: { id: { in: wanted } }, limit: wanted.length });
    for (const user of result.docs as BaseDocument[]) {
      const name = [titleField && user[titleField], user.name, user.fullName, user.email].find(
        (value): value is string => typeof value === "string" && value.trim().length > 0,
      );
      if (name) names.set(String(user.id), name);
    }
  }
  return names;
}

/** Adds the person's name to each record, under `nameKey`, where the person can still be found. */
export async function withActorNames<T extends Record<string, unknown>>(
  config: DyrectedConfig,
  docs: T[],
  idKey: string,
  nameKey: string,
): Promise<T[]> {
  const names = await resolveActorNames(config, docs.map((doc) => doc[idKey]));
  return docs.map((doc) => {
    const name = names.get(String(doc[idKey]));
    return name ? { ...doc, [nameKey]: name } : doc;
  });
}
