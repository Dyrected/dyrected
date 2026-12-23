import RsvpLink from "./app/components/RsvpLink.vue";
import AuthorAnalytics from "./app/components/AuthorAnalytics.vue";
import InventoryHubPage from "./app/components/admin/InventoryHubPage.vue";

/**
 * Custom admin components bundled into `components.js` by `dyrected bundle` / `dyrected deploy`
 * so they render inside the Dyrected Cloud-hosted admin as well as self-hosted Nuxt.
 */
export default {
  fields: {
    rsvpLink: RsvpLink,
  },
  AuthorAnalytics,
  pages: {
    "catalog.inventoryHub": InventoryHubPage,
  },
};
