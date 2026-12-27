import { defineComponent, h, type PropType } from 'vue';
import { linkAttributes, type DyrectedLinkValue } from '@dyrected/sdk';

/**
 * Renders a Dyrected `url` field as a link. The text is the default slot, or the label the editor wrote, or the
 * address. "Open in new tab" and "nofollow" are applied. Renders nothing when there is no address.
 *
 * @example
 *   <DyrectedLink :value="page.cta" class="button" />
 */
export const DyrectedLink = defineComponent({
  name: 'DyrectedLink',
  props: {
    value: { type: [String, Object] as PropType<DyrectedLinkValue>, default: undefined },
  },
  setup(props, { slots }) {
    return () => {
      const link = linkAttributes(props.value);
      if (!link) return null;
      return h('a', { href: link.href, target: link.target, rel: link.rel }, slots.default?.() ?? link.label);
    };
  },
});
