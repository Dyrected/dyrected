import { defineComponent, type Component, type RenderFunction } from 'vue';
import type { AdminFieldComponentProps } from '@dyrected/admin/public';

// Vue only hands a component the props it declares, so list every one the admin passes.
const FIELD_PROPS = [
  'value', 'onChange', 'field', 'path', 'disabled', 'collection', 'context', 'doc', 'docs', 'data', 'record', 'row',
];

/**
 * Builds a typed custom field from a `setup` function that returns a render function.
 * With `<script setup>`, use `useField()` and `useDocument()` instead.
 *
 * @example
 * export default defineFieldComponent<string, Rsvp>((props) => {
 *   return () => h('button', `Send to ${props.doc?.leadPhone}`);
 * });
 */
export function defineFieldComponent<TValue = unknown, TDoc = Record<string, unknown>>(
  setup: (props: AdminFieldComponentProps<TValue, TDoc>) => RenderFunction,
): Component {
  return defineComponent({
    name: 'DyrectedFieldComponent',
    inheritAttrs: false,
    props: FIELD_PROPS,
    setup: (props) => setup(props as unknown as AdminFieldComponentProps<TValue, TDoc>),
  });
}
