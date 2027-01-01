import * as React from "react";
import { ActiveDocumentContext } from "../providers/active-document-context";
import type { FormDocument } from "../providers/document-context";

/** What `useDocument()` returns. */
export interface UseDocumentResult<TDoc = FormDocument> {
  /**
   * The whole record, including fields your component is not bound to. In a form it
   * carries the unsaved values. It is partial because a new record is still being
   * filled in, and a bulk action has no single record (the object is then empty).
   */
  doc: Partial<TDoc>;
  /** The record's ID. `undefined` when creating, for globals and in bulk actions. */
  id: string | undefined;
}

const NO_DOCUMENT: FormDocument = {};

/** Turns the context value into the hook result. Shared with the Vue bridge. */
export function buildDocumentResult<TDoc = FormDocument>(doc: FormDocument | undefined): UseDocumentResult<TDoc> {
  const record = (doc ?? NO_DOCUMENT) as Partial<TDoc> & { id?: unknown };
  const id = record.id === undefined || record.id === null || record.id === "" ? undefined : String(record.id);
  return { doc: record, id };
}

/**
 * The record your custom component is looking at, with its `id`.
 *
 * Works in custom fields and forms, action dialogs and detail views.
 *
 * @example
 * const { doc, id } = useDocument<Rsvp>();
 */
export function useDocument<TDoc = FormDocument>(): UseDocumentResult<TDoc> {
  const context = React.useContext(ActiveDocumentContext);
  if (!context) {
    throw new Error(
      "useDocument() only works inside a record: a custom field (`components.fields`), a custom form (`components.forms`), an action dialog or a detail view.",
    );
  }
  return React.useMemo(() => buildDocumentResult<TDoc>(context.doc), [context.doc]);
}
