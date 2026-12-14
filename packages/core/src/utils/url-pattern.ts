/**
 * Fills the placeholders of a URL pattern with values from a document.
 *
 * Three spellings are accepted, so a pattern written for any of Dyrected's
 * docs examples resolves the same way:
 *
 * - `{field}`: `"/blog/{slug}"` becomes `"/blog/hello"`
 * - `{{field}}`: `"/blog/{{slug}}"` becomes `"/blog/hello"`
 * - `:field`: `"/blog/:slug"` becomes `"/blog/hello"`
 *
 * A field that is missing, `null` or `undefined` becomes an empty string, and a
 * number is written as text. A `:` only starts a placeholder when a letter or
 * underscore follows, so `https://example.com:3000/` keeps its port.
 *
 * This fills placeholders only. Expressions such as `siteUrl + '/blog/' + slug`
 * are evaluated separately.
 *
 * @example
 * interpolateUrlPattern("/{category}/{slug}", { category: "blog", slug: "hello" })
 * // "/blog/hello"
 */
export function interpolateUrlPattern(
  pattern: string,
  doc: Record<string, unknown> | null | undefined,
): string {
  const read = (key: string): string => {
    const value = doc?.[key.trim()];
    return value === null || value === undefined ? "" : String(value);
  };

  return pattern
    .replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, key: string) => read(key))
    .replace(/\{(\w+)\}/g, (_, key: string) => read(key))
    .replace(/:([A-Za-z_]\w*)/g, (_, key: string) => read(key));
}
