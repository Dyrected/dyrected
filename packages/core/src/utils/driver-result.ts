/**
 * A database adapter reports how many rows an update touched on the document it returns, so that a
 * conditional update can tell whether it won. It is not part of the document: drop it before the
 * document reaches hooks, the audit log or a caller.
 */
export function withoutDriverResult<T extends object>(doc: T): T {
  if (!("affectedRows" in doc)) return doc;
  const { affectedRows: _affectedRows, ...rest } = doc as T & { affectedRows?: unknown };
  return rest as T;
}
