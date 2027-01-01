import { createContext } from "react";
import type { FormDocument } from "./document-context";

/** The record the surrounding surface is about: a form, an action dialog or a detail view. */
export interface ActiveDocumentContextValue {
  /** `undefined` when the surface has no single record, such as a bulk action. */
  doc: FormDocument | undefined;
}

export const ActiveDocumentContext = createContext<ActiveDocumentContextValue | null>(null);
