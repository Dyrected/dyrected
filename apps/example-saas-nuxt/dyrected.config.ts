import { defineConfig, defineWorkspace, definePage } from "@dyrected/core";
import { exampleSaasAccessPolicies } from "./dyrected/access-policies";
import { postgresAdapter } from "@dyrected/db-postgres";
import { formBuilderPlugin } from "@dyrected/plugin-form-builder";
import { notificationsPlugin } from "@dyrected/plugin-notifications";
import { seoPlugin } from "@dyrected/plugin-seo";
import { seoOptions } from "./seo-options";
// Collections
import { Media } from "./dyrected/collections/media";
import { Admin } from "./dyrected/collections/admin";
import { Pages } from "./dyrected/collections/pages";
import { Blog } from "./dyrected/collections/blog";
import { Products } from "./dyrected/collections/products";
import { Authors } from "./dyrected/collections/authors";
import { exampleSaasTheme } from "./theme/site-theme";

// Globals
import { Settings } from "./dyrected/globals/settings";
import { Navigation } from "./dyrected/globals/navigation";
import { Footer } from "./dyrected/globals/footer";

// Hosted by default. Set DATABASE_URL to run this app against its own Postgres instead.
const db = process.env.DATABASE_URL ? postgresAdapter({ url: process.env.DATABASE_URL }) : undefined;
export default defineConfig({
  // Queues messages in an Outbox and sends them from a scheduled task. A webhook needs no provider
  // account, so it is the easiest channel to try: point it at any URL that accepts a POST.
  plugins: [
    // Registers forms before notifications so rules can watch `form-builder_submissions`.
    formBuilderPlugin(),
    // Adds SEO and social fields to pages and blog posts, with a live Google, X and LinkedIn preview in the editor.
    seoPlugin(seoOptions),
    notificationsPlugin({
      webhook: { url: process.env.NOTIFICATIONS_WEBHOOK_URL ?? "http://localhost:4010/hook", secret: "example-signing-secret" },
    }),
  ],
  accessPolicies: exampleSaasAccessPolicies,
  collections: [Admin, Media, Pages, Blog, Products, Authors],
  globals: [Settings, Navigation, Footer],
  admin: {
    branding: exampleSaasTheme.adminBranding,
    meta: { titleSuffix: "| SnackTrack CMS" },
    navigation: [
      defineWorkspace({
        collection: "products",
        group: { name: "Catalog", icon: "Boxes", defaultExpanded: true, order: 10 },
        order: 1,
      }),
      definePage({
        slug: "inventory-hub",
        label: "Inventory Hub",
        icon: "PackageCheck",
        group: "Catalog",
        order: 2,
        component: "catalog.inventoryHub",
      }),
      defineWorkspace({
        collection: "pages",
        group: { name: "Content", icon: "FileText", defaultExpanded: true, order: 20 },
        order: 1,
      }),
      defineWorkspace({
        collection: "blog",
        group: "Content",
        order: 2,
      }),
      defineWorkspace({
        collection: "authors",
        group: "Content",
        order: 3,
      }),
      defineWorkspace({
        collection: "media",
        group: "Content",
        order: 4,
      }),
      defineWorkspace({
        global: "settings",
        group: { name: "Settings", icon: "Settings", defaultExpanded: false, order: 30 },
        order: 1,
      }),
      defineWorkspace({
        global: "navigation",
        group: "Settings",
        order: 2,
      }),
      defineWorkspace({
        global: "footer",
        group: "Settings",
        order: 3,
      }),
      defineWorkspace({
        collection: "admin",
        label: "Team Members",
        group: "Settings",
        order: 4,
      }),
    ],
  },
  db,
});
