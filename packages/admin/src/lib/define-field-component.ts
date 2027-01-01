import type { ComponentType } from "react";
import type { AdminFieldComponentProps } from "../types/admin-components";

/**
 * Types a custom field component. It returns the component unchanged.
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
