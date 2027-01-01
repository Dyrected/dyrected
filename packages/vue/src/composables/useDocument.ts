import { computed, inject, type ComputedRef, type InjectionKey, type ShallowRef } from 'vue';
import { ActiveDocumentContext, buildDocumentResult, type ActiveDocumentContextValue, type UseDocumentResult } from '@dyrected/admin/public';

export type { UseDocumentResult };

/** Ambient key the bridge provides wherever a custom component has a record around it. */
export const DYRECTED_ACTIVE_DOCUMENT_KEY: InjectionKey<ShallowRef<ActiveDocumentContextValue>> =
  Symbol.for('dyrected.active-document');

/** Same shape as `UseDocumentResult`, as refs. */
export interface VueUseDocumentResult<TDoc> {
  doc: ComputedRef<UseDocumentResult<TDoc>['doc']>;
  id: ComputedRef<string | undefined>;
}

/**
 * The record your custom component is looking at, with its `id`. Mirrors `useDocument()`
 * in `@dyrected/react`; read both through `.value`.
 *
 * @example
 * const { doc, id } = useDocument<Rsvp>();
 */
export function useDocument<TDoc = Record<string, any>>(): VueUseDocumentResult<TDoc> {
  // A Cloud components bundle runs inside whichever admin loads it, which can be older than this package.
  if (!ActiveDocumentContext) {
    throw new Error('useDocument() needs a newer admin. Update `@dyrected/admin` to the same version as `@dyrected/vue`.');
  }
  const context = inject(DYRECTED_ACTIVE_DOCUMENT_KEY, null);
  if (!context) {
    throw new Error(
      'useDocument() only works inside a record: a custom field (`components.fields`), a custom form (`components.forms`), an action dialog or a detail view.',
    );
  }
  const result = computed(() => buildDocumentResult<TDoc>(context.value.doc));
  return {
    doc: computed(() => result.value.doc),
    id: computed(() => result.value.id),
  };
}
