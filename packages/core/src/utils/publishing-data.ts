/**
 * Drops the publishing data a client sent. The live copy and the workflow state are only ever set by the server,
 * or a save could publish content nobody approved.
 */
export function withoutPublishingData(data: Record<string, unknown>): Record<string, unknown> {
  const { __published: _published, __workflow: _workflow, _workflow: _presented, ...content } = data;
  return content;
}

/** The files an entry's live copy still uses, when they are not the ones the working copy uses. */
export function publishedFileOf(doc: Record<string, unknown>): Record<string, unknown> | undefined {
  const live = doc.__published as Record<string, unknown> | null | undefined;
  return live?.filename && live.filename !== doc.filename ? live : undefined;
}
