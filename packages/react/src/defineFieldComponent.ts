import type { ComponentType } from 'react';
import type { AdminFieldComponentProps } from '@dyrected/admin/public';

/**
 * Types a custom field component. It returns the component unchanged.
 *
 * Defined here, not re-exported, because it runs when your module loads: an older
 * admin without it must not take the whole components bundle down.
 *
 * @example
 * const SendButton = defineFieldComponent<string, Rsvp>(({ value, doc }) => (
 *   <button>Send to {doc?.leadPhone}</button>
 * ));
 */
export function defineFieldComponent<TValue = unknown, TDoc = Record<string, unknown>>(
  component: ComponentType<AdminFieldComponentProps<TValue, TDoc>>,
): ComponentType<AdminFieldComponentProps<TValue, TDoc>> {
  return component;
}
