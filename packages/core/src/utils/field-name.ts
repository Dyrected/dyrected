/**
 * Characters that can end a quoted string or identifier in a query (quotes, backtick, backslash, control characters),
 * be read as a placeholder (`?`) or change a Postgres JSON path (`{`, `}`, `,`), plus a leading `$`, which MongoDB
 * reads as an operator.
 */
const UNSAFE_FIELD_NAME = /^$|^\$|["'`\\?{},\u0000-\u001f]/;

/**
 * Refuses a field name that could change the meaning of a query. Field names arrive from requests, in `where` filters
 * and in the keys of an update, and database adapters write some of them into the query itself.
 *
 * @param field - The name as the caller sent it.
 * @returns The same name.
 * @throws An error with `statusCode` 400 when the name has one of those characters.
 */
export function assertFieldName(field: string): string {
  if (UNSAFE_FIELD_NAME.test(field)) {
    throw Object.assign(
      new Error(`"${field}" is not a field name. Field names cannot contain quotes, backslashes, "?", ",", "{" or "}", or start with "$".`),
      { statusCode: 400 },
    );
  }
  return field;
}
