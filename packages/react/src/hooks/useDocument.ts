import { useDocument as useAdminDocument, type UseDocumentResult } from '@dyrected/admin/public';

/**
 * The record your custom component is looking at, with its `id`.
 *
 * Works in custom fields and forms, action dialogs and detail views.
 *
 * @example
 * const { doc, id } = useDocument<Rsvp>();
 */
export function useDocument<TDoc = Record<string, any>>(): UseDocumentResult<TDoc> {
  // A Cloud components bundle runs inside whichever admin loads it, which can be older than this package.
  if (!useAdminDocument) {
    throw new Error('useDocument() needs a newer admin. Update `@dyrected/admin` to the same version as `@dyrected/react`.');
  }
  return useAdminDocument<TDoc>();
}
