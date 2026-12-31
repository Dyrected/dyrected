import { defineComponent, onBeforeUnmount, onMounted, watch, type PropType } from 'vue'
import { mountEditBar, registerEditTarget } from '@dyrected/sdk/edit-bar'

/**
 * The "Edit this page" button for signed-in editors. Add it once, in your root layout.
 * Visitors see nothing. It needs `admin.editBar.enabled` in your Dyrected config.
 *
 * @example
 * <DyrectedEditBar admin-url="/admin" />
 */
export const DyrectedEditBar = defineComponent({
  name: 'DyrectedEditBar',
  props: {
    /** Where the admin is mounted. A path on this website, or a full URL. @default "/admin" */
    adminUrl: { type: String, default: undefined },
    /** Project ID, when the project uses one. Must match the one the admin uses. */
    projectId: { type: String, default: undefined },
    /** The words on the button. @default "Edit this page" */
    label: { type: String, default: undefined },
    /** Which bottom corner the button sits in. @default "bottom-right" */
    position: { type: String as PropType<'bottom-right' | 'bottom-left'>, default: undefined },
    /** Where the button goes on a page with no edit target. Without it the button is hidden there. */
    fallbackUrl: { type: String, default: undefined },
    /** Server route that sets the cookie, so Safari keeps it longer than 7 days. */
    hintRoute: { type: String, default: undefined },
    /** How long this browser counts as an editor's, in seconds. @default 31536000 */
    cookieMaxAgeSeconds: { type: Number, default: undefined },
  },
  setup(props) {
    let unmount = () => {}
    const mount = () => {
      unmount()
      unmount = mountEditBar({ ...props })
    }
    onMounted(mount)
    watch(() => Object.values(props).join('|'), mount)
    onBeforeUnmount(() => unmount())
    return () => null
  },
})

/**
 * Tells the edit button what this page shows.
 *
 * @example
 * <DyrectedEditTarget collection="pages" :id="page.id" />
 * <DyrectedEditTarget global="header" />
 */
export const DyrectedEditTarget = defineComponent({
  name: 'DyrectedEditTarget',
  props: {
    collection: { type: String, default: undefined },
    id: { type: [String, Number], default: undefined },
    global: { type: String, default: undefined },
    /** Menu wording for a global, for example "header" in "Edit header". */
    label: { type: String, default: undefined },
    /** For a header or footer: listed in the menu, never what "Edit this page" opens. */
    shared: { type: Boolean, default: false },
  },
  setup(props) {
    let unregister = () => {}
    const register = () => {
      unregister()
      unregister = registerEditTarget({ ...props })
    }
    onMounted(register)
    watch(() => [props.collection, props.id, props.global, props.label, props.shared], register)
    onBeforeUnmount(() => unregister())
    return () => null
  },
})
