import { defineCollection, defineConfig, defineGlobal } from "@dyrected/core";

/*
 * The content of "Sunrise Bakery", a made-up business that OpenAI's reviewers test the Dyrected plugin on.
 * The test cases in ../submission.md name these pages and values, so change both together.
 */

// Anyone may read the published content. Only a signed-in person may change it.
const access = { read: true, create: "user != null", update: "user != null", delete: "user != null" };

const days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const label = (day: string) => day[0]!.toUpperCase() + day.slice(1);

export default defineConfig({
  collections: [
    defineCollection({
      slug: "pages",
      labels: { singular: "Page", plural: "Pages" },
      drafts: true,
      access,
      fields: [
        { name: "title", type: "text", label: "Title", required: true },
        { name: "slug", type: "text", label: "Address", required: true, unique: true },
        { name: "headline", type: "text", label: "Headline" },
        { name: "body", type: "richText", label: "Text" },
      ],
      initialDataKey: "slug",
      initialData: [
        {
          slug: "home",
          title: "Home",
          headline: "Fresh bread every morning",
          body: "<p>Sunrise Bakery bakes bread and pastries on Market Street.</p>",
        },
        {
          slug: "about",
          title: "About",
          headline: "A small bakery with a long proof",
          body: "<p>We let our dough rest overnight and bake it before the street wakes up.</p>",
        },
        {
          slug: "menu",
          title: "Menu",
          headline: "What we bake",
          body: "<ul><li>Sourdough loaf</li><li>Seeded rye</li><li>Butter croissant</li><li>Cinnamon bun</li></ul>",
        },
        {
          slug: "catering",
          title: "Catering",
          headline: "Bread for your event",
          body: "<p>Order trays of pastries and sandwich loaves two days ahead.</p>",
        },
      ],
    }),
    defineCollection({
      slug: "blog-posts",
      labels: { singular: "Blog post", plural: "Blog posts" },
      drafts: true,
      access,
      fields: [
        { name: "title", type: "text", label: "Title", required: true },
        { name: "slug", type: "text", label: "Address", required: true, unique: true },
        { name: "body", type: "richText", label: "Text" },
      ],
      initialDataKey: "slug",
      initialData: [
        {
          slug: "meet-our-sourdough",
          title: "Meet our sourdough",
          body: "<p>Our starter is fed every evening, and the loaves go into the oven at five.</p>",
        },
      ],
    }),
  ],
  globals: [
    defineGlobal({
      slug: "site-settings",
      label: "Opening hours",
      access: { read: true, update: "user != null" },
      fields: days.map((day) => ({ name: day, type: "text" as const, label: label(day) })),
      initialData: {
        monday: "8am to 4pm",
        tuesday: "7am to 5pm",
        wednesday: "7am to 5pm",
        thursday: "7am to 5pm",
        friday: "7am to 6pm",
        saturday: "8am to 3pm",
        sunday: "Closed",
      },
    }),
  ],
});
