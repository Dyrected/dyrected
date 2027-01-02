type Named = { slug: string; auth?: unknown; upload?: unknown };

/**
 * What an editor could change, which is how setup tells a fresh project from a set-up one.
 * Accounts and the `media` library come with every new project, so neither counts.
 */
export function setupContent<C extends Named, G extends { slug: string }>(
  schemas?: { collections?: C[]; globals?: G[] } | null,
) {
  const collections = (schemas?.collections ?? []).filter(
    (collection) => !collection.auth && !collection.slug.startsWith("__") && !(collection.upload && collection.slug === "media"),
  );
  const globals = (schemas?.globals ?? []).filter((global) => !global.slug.startsWith("__"));
  return { collections, globals, hasContent: collections.length + globals.length > 0 };
}
