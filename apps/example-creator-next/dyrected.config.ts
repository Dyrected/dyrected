import {
  defineArrayField,
  defineBooleanField,
  defineCollection,
  defineConfig,
  defineDateTimeField,
  defineGlobal,
  defineJoinField,
  defineNumberField,
  defineObjectField,
  defineRelationshipField,
  defineSelectField,
  defineTextField,
  defineTextareaField,
  defineView,
  defineWorkspace,
  definePage,
  defineAction,
  displaySection,
  displayField,
  displayAction,
  displayTabs,
  displayTab,
  displayRepeat,
  displayComputed,
  displayDivider,
  displayText,
  defineTab,
  defineKanbanView,
  z,
} from "@dyrected/core";
import type { Block, CollectionConfig, Field } from "@dyrected/core";
import { postgresAdapter } from "@dyrected/db-postgres";
import { formBuilderPlugin } from "@dyrected/plugin-form-builder";
import { notificationsPlugin } from "@dyrected/plugin-notifications";
import { seoPlugin } from "@dyrected/plugin-seo";
import { seoOptions } from "./seo-options";
import { CloudinaryStorageAdapter } from "@dyrected/storage-cloudinary";

import aboutContent from "./src/app/about/about-content.json";
import blogContent from "./src/app/blog/blog-content.json";
import bookingContent from "./src/app/booking/booking-content.json";
import contactContent from "./src/app/contact/contact-content.json";
import homeContent from "./src/app/home-content.json";
import resultsContent from "./src/app/assessment/results/results-content.json";
import servicesContent from "./src/app/services/services-content.json";
import sharedContent from "./src/lib/shared-content.json";
import siteContent from "./src/lib/site-content.json";

const publicRead = "true";
const staffWrite = "user.roles != null && ('admin' in user.roles || 'editor' in user.roles)";
const adminOnly = "user.roles != null && ('admin' in user.roles)";

const linkFields = [
  defineTextField({ name: "label", label: "Label", required: true }),
  defineTextField({ name: "href", label: "Link URL", required: true }),
] satisfies Field[];

const actionFields = [
  ...linkFields,
  defineSelectField({
    name: "variant",
    label: "Variant",
    options: ["primary", "secondary"],
  }),
] satisfies Field[];

const imageFields = [
  defineRelationshipField({ name: "asset", label: "Media asset", relationTo: "media" }),
  defineTextField({ name: "src", label: "Fallback image path", required: true }),
  defineTextField({ name: "alt", label: "Alt text", required: true }),
] satisfies Field[];

const heroFields = [
  defineTextField({ name: "badge", label: "Badge" }),
  defineTextField({ name: "titlePrefix", label: "Title prefix", required: true }),
  defineTextField({ name: "titleHighlight", label: "Title highlight", required: true }),
  defineTextareaField({ name: "description", label: "Description", required: true }),
  defineObjectField({ name: "image", label: "Image", fields: imageFields }),
  defineArrayField({ name: "actions", label: "Actions", fields: actionFields }),
] satisfies Field[];

const ctaFields = [
  defineTextField({ name: "title", label: "Title", required: true }),
  defineTextareaField({ name: "description", label: "Description", required: true }),
  defineArrayField({ name: "actions", label: "Actions", fields: actionFields }),
] satisfies Field[];

const SimulatorBlock = {
  slug: "timelineSimulator",
  labels: { singular: "Timeline simulator", plural: "Timeline simulators" },
  fields: [
    { name: "title", label: "Title", type: "text", required: true },
    { name: "titleHighlight", label: "Title highlight", type: "text", required: true },
    { name: "description", label: "Description", type: "textarea", required: true },
    { name: "widgetLabel", label: "Widget label", type: "text", required: true },
    { name: "scoreLabel", label: "Score label", type: "text", required: true },
    {
      name: "sliderLabels",
      label: "Slider labels",
      type: "array",
      fields: [{ name: "label", label: "Label", type: "text", required: true }],
    },
    {
      name: "statLabels",
      label: "Stat labels",
      type: "array",
      fields: [{ name: "label", label: "Label", type: "text", required: true }],
    },
    {
      name: "ranges",
      label: "Ranges",
      type: "array",
      fields: [
        { name: "maxVal", label: "Maximum value", type: "number", required: true },
        { name: "title", label: "Title", type: "text", required: true },
        { name: "focus", label: "Daily focus", type: "text", required: true },
        { name: "finished", label: "Projects done", type: "text", required: true },
        { name: "status", label: "Status", type: "text", required: true },
        { name: "statusColor", label: "Status color classes", type: "text", required: true },
        { name: "comment", label: "Comment", type: "textarea", required: true },
      ],
    },
  ],
} satisfies Block;

const StepsBlock = {
  slug: "steps",
  labels: { singular: "Steps", plural: "Steps" },
  fields: [
    { name: "title", label: "Title", type: "text", required: true },
    { name: "titleHighlight", label: "Title highlight", type: "text", required: true },
    { name: "description", label: "Description", type: "textarea", required: true },
    {
      name: "steps",
      label: "Steps",
      type: "array",
      fields: [
        { name: "step", label: "Step number", type: "text", required: true },
        { name: "title", label: "Title", type: "text", required: true },
        { name: "desc", label: "Description", type: "textarea", required: true },
      ],
    },
  ],
} satisfies Block;

const FeaturedAssessmentBlock = {
  slug: "featuredAssessment",
  labels: { singular: "Featured assessment", plural: "Featured assessments" },
  fields: [
    { name: "badge", label: "Badge", type: "text", required: true },
    { name: "title", label: "Title", type: "text", required: true },
    { name: "description", label: "Description", type: "textarea", required: true },
    { name: "action", label: "Action", type: "object", fields: linkFields },
  ],
} satisfies Block;

const TestimonialsBlock = {
  slug: "testimonials",
  labels: { singular: "Testimonials", plural: "Testimonials" },
  fields: [
    { name: "title", label: "Title", type: "text", required: true },
    { name: "titleHighlight", label: "Title highlight", type: "text", required: true },
    { name: "description", label: "Description", type: "textarea", required: true },
    {
      name: "list",
      label: "Testimonials",
      type: "array",
      fields: [
        { name: "quote", label: "Quote", type: "textarea", required: true },
        { name: "author", label: "Author", type: "text", required: true },
        { name: "title", label: "Title", type: "text", required: true },
        { name: "avatar", label: "Avatar initials", type: "text", required: true },
      ],
    },
  ],
} satisfies Block;

const ProfileBlock = {
  slug: "profile",
  labels: { singular: "Profile", plural: "Profiles" },
  fields: [
    { name: "badge", label: "Badge", type: "text", required: true },
    { name: "name", label: "Name", type: "text", required: true },
    { name: "title", label: "Title", type: "text", required: true },
    { name: "image", label: "Image", type: "object", fields: imageFields },
    {
      name: "bioParagraphs",
      label: "Bio paragraphs",
      type: "array",
      fields: [{ name: "text", label: "Text", type: "textarea", required: true }],
    },
    { name: "specialization", label: "Specialization", type: "text", required: true },
    { name: "experience", label: "Experience", type: "text", required: true },
  ],
} satisfies Block;

const ValuesBlock = {
  slug: "values",
  labels: { singular: "Values", plural: "Values" },
  fields: [
    { name: "titlePrefix", label: "Title prefix", type: "text", required: true },
    { name: "titleHighlight", label: "Title highlight", type: "text", required: true },
    { name: "description", label: "Description", type: "textarea", required: true },
    {
      name: "list",
      label: "Values",
      type: "array",
      fields: [
        { name: "icon", label: "Icon", type: "icon", required: true },
        { name: "title", label: "Title", type: "text", required: true },
        { name: "desc", label: "Description", type: "textarea", required: true },
      ],
    },
  ],
} satisfies Block;

const FaqBlock = {
  slug: "faq",
  labels: { singular: "FAQ", plural: "FAQs" },
  fields: [
    { name: "title", label: "Title", type: "text", required: true },
    { name: "description", label: "Description", type: "textarea", required: true },
    {
      name: "list",
      label: "Questions",
      type: "array",
      fields: [
        { name: "q", label: "Question", type: "text", required: true },
        { name: "a", label: "Answer", type: "textarea", required: true },
      ],
    },
  ],
} satisfies Block;

const ServiceCopyBlock = {
  slug: "serviceCopy",
  labels: { singular: "Service copy", plural: "Service copy" },
  fields: [
    {
      name: "serviceGrid",
      label: "Service grid",
      type: "object",
      fields: [
        { name: "popularLabel", label: "Popular label", type: "text", required: true },
        { name: "priceSuffix", label: "Price suffix", type: "text", required: true },
        { name: "actionLabel", label: "Action label", type: "text", required: true },
      ],
    },
    {
      name: "warningCallout",
      label: "Warning callout",
      type: "object",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea", required: true },
        { name: "actionLabel", label: "Action label", type: "text", required: true },
        { name: "href", label: "Link URL", type: "text", required: true },
      ],
    },
  ],
} satisfies Block;

const ContactBlock = {
  slug: "contact",
  labels: { singular: "Contact content", plural: "Contact content" },
  fields: [
    {
      name: "channelsIntro",
      label: "Channels intro",
      type: "object",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea", required: true },
      ],
    },
    {
      name: "channels",
      label: "Channels",
      type: "array",
      fields: [
        { name: "icon", label: "Icon", type: "icon", required: true },
        { name: "title", label: "Title", type: "text", required: true },
        { name: "detail", label: "Detail", type: "textarea", required: true },
        {
          name: "variant",
          label: "Variant",
          type: "select",
          options: ["primary", "secondary", "muted"],
          required: true,
        },
      ],
    },
    {
      name: "subjectOptions",
      label: "Subject options",
      type: "array",
      fields: [{ name: "option", label: "Option", type: "text", required: true }],
    },
    {
      name: "success",
      label: "Success message",
      type: "object",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea", required: true },
        { name: "actionLabel", label: "Action label", type: "text", required: true },
      ],
    },
  ],
} satisfies Block;

const BookingBlock = {
  slug: "booking",
  labels: { singular: "Booking content", plural: "Booking content" },
  fields: [
    {
      name: "serviceStep",
      label: "Service step",
      type: "object",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea", required: true },
      ],
    },
    {
      name: "intakeStep",
      label: "Intake step",
      type: "object",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea", required: true },
        {
          name: "fields",
          label: "Fields",
          type: "array",
          fields: [
            { name: "key", label: "Key", type: "text", required: true },
            { name: "label", label: "Label", type: "text", required: true },
            { name: "placeholder", label: "Placeholder", type: "textarea", required: true },
          ],
        },
        { name: "actionLabel", label: "Action label", type: "text", required: true },
      ],
    },
    {
      name: "scheduleStep",
      label: "Schedule step",
      type: "object",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea", required: true },
        {
          name: "dates",
          label: "Dates",
          type: "array",
          fields: [
            { name: "label", label: "Label", type: "text", required: true },
            { name: "desc", label: "Description", type: "text", required: true },
          ],
        },
        {
          name: "times",
          label: "Times",
          type: "array",
          fields: [{ name: "time", label: "Time", type: "text", required: true }],
        },
        { name: "actionLabel", label: "Action label", type: "text", required: true },
      ],
    },
    {
      name: "successStep",
      label: "Success step",
      type: "object",
      fields: [
        { name: "badge", label: "Badge", type: "text", required: true },
        { name: "title", label: "Title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea", required: true },
        { name: "note", label: "Note", type: "textarea", required: true },
        { name: "actions", label: "Actions", type: "array", fields: actionFields },
      ],
    },
  ],
} satisfies Block;

const AssessmentResultsBlock = {
  slug: "assessmentResults",
  labels: { singular: "Assessment results content", plural: "Assessment results content" },
  fields: [
    {
      name: "header",
      label: "Header",
      type: "object",
      fields: [
        { name: "badge", label: "Badge", type: "text", required: true },
        { name: "title", label: "Title", type: "text", required: true },
      ],
    },
    {
      name: "saveReport",
      label: "Save report",
      type: "object",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea", required: true },
        { name: "actionLabel", label: "Action label", type: "text", required: true },
      ],
    },
    {
      name: "bookingCta",
      label: "Booking call to action",
      type: "object",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea", required: true },
        { name: "actionLabel", label: "Action label", type: "text", required: true },
        { name: "href", label: "Link URL", type: "text", required: true },
      ],
    },
  ],
} satisfies Block;

const FinalCtaBlock = {
  slug: "finalCta",
  labels: { singular: "Final call to action", plural: "Final calls to action" },
  fields: ctaFields,
} satisfies Block;

const richTextFromHtml = (html: string) => ({
  type: "doc",
  content: Array.from(html.matchAll(/<p>(.*?)<\/p>/g)).map((match) => ({
    type: "paragraph",
    content: [{ type: "text", text: match[1].replace(/&mdash;/g, "—") }],
  })),
});

const normalizeStringArray = (items: string[], key: string) => items.map((item) => ({ [key]: item }));

const Admins = defineCollection({
  slug: "__admins",
  labels: { singular: "Admin", plural: "Admins" },
  auth: true,
  admin: {
    hidden: false,
    useAsTitle: "name",
  },
  fields: [
    { name: "name", label: "Name", type: "text", required: true },
    {
      name: "roles",
      label: "Roles",
      type: "multiSelect",
      options: ["owner", "admin", "editor"],
      required: true,
    },
  ],
  access: {
    read: adminOnly,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
});

const Media = defineCollection({
  slug: "media",
  labels: { singular: "Media item", plural: "Media" },
  upload: {
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"],
  },
  fields: [
    { name: "alt", label: "Alt text", type: "text", required: true },
    { name: "caption", label: "Caption", type: "textarea" },
  ],
  access: {
    read: publicRead,
    create: `(${staffWrite}) || (user != null && user.service == 'form-builder/submit')`,
    update: staffWrite,
    delete: `(${adminOnly}) || (user != null && user.service == 'form-builder/submit')`,
  },
});

const SiteSettings = defineGlobal({
  slug: "site-settings",
  label: "Site settings",
  fields: [
    {
      name: "seo",
      label: "SEO defaults",
      type: "object",
      fields: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "description", label: "Description", type: "textarea", required: true },
      ],
    },
    {
      name: "brand",
      label: "Brand",
      type: "object",
      fields: [
        { name: "name", label: "Name", type: "text", required: true },
        { name: "descriptor", label: "Descriptor", type: "text", required: true },
      ],
    },
    {
      name: "navigation",
      label: "Navigation",
      type: "object",
      fields: [
        { name: "links", label: "Links", type: "array", fields: linkFields },
        { name: "dashboardLabel", label: "Dashboard label", type: "text", required: true },
        { name: "diagnosticLabel", label: "Diagnostic label", type: "text", required: true },
        { name: "mobileAssessmentLabel", label: "Mobile assessment label", type: "text", required: true },
      ],
    },
    {
      name: "footer",
      label: "Footer",
      type: "object",
      fields: [
        { name: "tagline", label: "Tagline", type: "textarea", required: true },
        { name: "socialLinks", label: "Social links", type: "array", fields: linkFields },
        {
          name: "linkGroups",
          label: "Link groups",
          type: "array",
          fields: [
            { name: "title", label: "Title", type: "text", required: true },
            { name: "links", label: "Links", type: "array", fields: linkFields },
          ],
        },
        {
          name: "newsletter",
          label: "Newsletter",
          type: "object",
          fields: [
            { name: "title", label: "Title", type: "text", required: true },
            { name: "description", label: "Description", type: "textarea", required: true },
            { name: "placeholder", label: "Placeholder", type: "text", required: true },
            { name: "successMessage", label: "Success message", type: "textarea", required: true },
          ],
        },
        { name: "copyright", label: "Copyright", type: "text", required: true },
        { name: "disclaimer", label: "Disclaimer", type: "textarea", required: true },
      ],
    },
  ],
  initialData: siteContent,
  detail: [
    displayComputed("Header links", "count(doc.navigation.links)", { span: 6 }),
    displayComputed("Footer links", "count(doc.footer.socialLinks)", { span: 6 }),
    displayTabs([
      displayTab(
        "Brand & SEO",
        [
          displaySection("Brand Identity", [
            displayField("brand.name", { span: 6 }),
            displayField("brand.descriptor", { span: 6 }),
          ]),
          displaySection("Search Engine Optimization", [
            displayField("seo.title", { span: 12 }),
            displayField("seo.description", { span: 12 }),
          ]),
        ],
        { icon: "Globe" },
      ),
      displayTab(
        "Navigation",
        [
          displaySection("Header Navigation", [
            displayField("navigation.dashboardLabel", { span: 4 }),
            displayField("navigation.diagnosticLabel", { span: 4 }),
            displayField("navigation.mobileAssessmentLabel", { span: 4 }),
            displayRepeat("navigation.links", [displayField("href", { hideLabel: true })], {
              span: 12,
              layout: "cards",
              titleField: "label",
              columns: 4,
            }),
          ]),
        ],
        { icon: "Compass" },
      ),
      displayTab(
        "Footer & Legal",
        [
          displaySection("Footer Content", [
            displayField("footer.tagline", { span: 12 }),
            displayField("footer.copyright", { span: 6 }),
            displayField("footer.disclaimer", { span: 6 }),
          ]),
          displaySection("Footer Links & Newsletter", [
            displayField("footer.socialLinks", { span: 6 }),
            displayField("footer.linkGroups", { span: 6 }),
            displayField("footer.newsletter", { span: 12 }),
          ]),
        ],
        { icon: "FileText" },
      ),
    ]),
  ],
  access: {
    read: () => true,
    update: ({ user }) =>
      Boolean(user?.roles?.some((role) => role === "admin" || role === "editor" || role === "owner")),
  },
});

const Pages = defineCollection({
  slug: "pages",
  labels: { singular: "Page", plural: "Pages" },
  admin: {
    useAsTitle: "title",
    // The home page lives at "/", and the assessment results page sits under /assessment.
    previewUrl: 'slug == "home" ? "/" : slug == "assessment-results" ? "/assessment/results" : "/" + slug',
  },
  detail: false,
  /*[
    displayField("slug", { span: 6, display: "copyable" }),
    displaySection(
      "Hero Section",
      [
        displayField("hero.badge", { span: 4, display: "badge" }),
        displayField("hero.titlePrefix", { span: 4 }),
        displayField("hero.titleHighlight", { span: 4 }),
        displayField("hero.description", { span: 12 }),
      ],
      { span: 12 },
    ),
    displaySection("Layout Blocks", [displayField("layout", { span: 12 })], { span: 12 }),
    displayComputed("totalBlocks", "count(doc.layout)"),
  ]*/
  fields: [
    { name: "slug", label: "Slug", type: "text", required: true, unique: true },
    { name: "title", label: "Title", type: "text", required: true },
    { name: "hero", label: "Hero", type: "object", fields: heroFields },
    {
      name: "layout",
      label: "Layout",
      type: "blocks",
      blocks: [
        SimulatorBlock,
        StepsBlock,
        FeaturedAssessmentBlock,
        TestimonialsBlock,
        FinalCtaBlock,
        ProfileBlock,
        ValuesBlock,
        FaqBlock,
        ServiceCopyBlock,
        ContactBlock,
        BookingBlock,
        AssessmentResultsBlock,
      ],
    },
  ],
  initialData: [
    {
      slug: "home",
      title: "Home",
      hero: homeContent.hero,
      layout: [
        {
          blockType: "timelineSimulator",
          ...homeContent.simulator,
          sliderLabels: normalizeStringArray(homeContent.simulator.sliderLabels, "label"),
          statLabels: normalizeStringArray(homeContent.simulator.statLabels, "label"),
        },
        { blockType: "steps", ...homeContent.howItWorks },
        { blockType: "featuredAssessment", ...homeContent.featuredAssessment },
        { blockType: "testimonials", ...homeContent.testimonials },
        { blockType: "finalCta", ...homeContent.finalCta },
      ],
    },
    {
      slug: "about",
      title: "About",
      hero: aboutContent.hero,
      layout: [
        {
          blockType: "profile",
          ...aboutContent.profile,
          bioParagraphs: normalizeStringArray(aboutContent.profile.bioParagraphs, "text"),
        },
        { blockType: "values", ...aboutContent.values },
        { blockType: "faq", ...aboutContent.faq },
      ],
    },
    {
      slug: "services",
      title: "Services",
      hero: servicesContent.hero,
      layout: [
        {
          blockType: "serviceCopy",
          serviceGrid: servicesContent.serviceGrid,
          warningCallout: servicesContent.warningCallout,
        },
      ],
    },
    {
      slug: "contact",
      title: "Contact",
      hero: contactContent.hero,
      layout: [
        {
          blockType: "contact",
          ...contactContent,
          subjectOptions: normalizeStringArray(contactContent.subjectOptions, "option"),
        },
      ],
    },
    {
      slug: "booking",
      title: "Booking",
      hero: { titlePrefix: "Book", titleHighlight: "Alignment", description: bookingContent.serviceStep.description },
      layout: [
        {
          blockType: "booking",
          ...bookingContent,
          scheduleStep: {
            ...bookingContent.scheduleStep,
            times: normalizeStringArray(bookingContent.scheduleStep.times, "time"),
          },
        },
      ],
    },
    {
      slug: "assessment-results",
      title: "Assessment Results",
      hero: {
        titlePrefix: "Assessment",
        titleHighlight: "Results",
        description: resultsContent.bookingCta.description,
      },
      layout: [{ blockType: "assessmentResults", ...resultsContent }],
    },
  ],
  access: {
    read: publicRead,
    create: staffWrite,
    update: staffWrite,
    delete: adminOnly,
  },
}) satisfies CollectionConfig;

const Services = defineCollection({
  slug: "services",
  labels: { singular: "Service", plural: "Services" },
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "price", "duration", "id"],
  },
  fields: [
    { name: "id", label: "Service ID", type: "text", required: true, unique: true },
    { name: "name", label: "Name", type: "text", required: true },
    { name: "description", label: "Description", type: "textarea", required: true },
    {
      name: "benefits",
      label: "Benefits",
      type: "array",
      fields: [{ name: "benefit", label: "Benefit", type: "textarea", required: true }],
    },
    { name: "duration", label: "Duration", type: "text", required: true },
    { name: "price", label: "Price", type: "text", required: true },
    defineRelationshipField({
      name: "gallery",
      label: "Service Photos",
      relationTo: "media",
      hasMany: true,
    }),
  ],
  defaultView: "service-catalog",
  views: [
    defineView({
      slug: "service-catalog",
      label: "Service Catalog",
      icon: "LayoutGrid",
      layout: "cards",
      columns: ["name", "duration", "price"],
    }),
  ],
  initialData: sharedContent.services.map((service) => ({
    ...service,
    benefits: normalizeStringArray(service.benefits, "benefit"),
    gallery:
      service.id === "future-alignment"
        ? ["med-fa-1", "med-fa-2", "med-fa-3"]
        : service.id === "timeline-upgrade"
          ? ["med-tu-1", "med-tu-2", "med-tu-3"]
          : ["med-ap-1", "med-ap-2", "med-ap-3"],
  })),
  access: {
    read: publicRead,
    create: staffWrite,
    update: staffWrite,
    delete: adminOnly,
  },
}) satisfies CollectionConfig;

const ArticleComments = defineCollection({
  slug: "article-comments",
  labels: { singular: "Comment", plural: "Comments" },
  admin: {
    useAsTitle: "authorName",
    defaultColumns: ["authorName", "status", "comment"],
  },
  // Detail-First: opening a comment from the BlogArticles "comments" join field
  // drawer (or from this collection's own list) shows this read-only summary
  // first, with inline-editable status/comment, instead of jumping into the
  // full edit form.
  detail: [
    displaySection("Comment", [
      displayField("authorName", { span: 6 }),
      displayField("authorEmail", { span: 6 }),
      displayField("status", { span: 4, display: "badge", editable: true }),
      displayField("comment", { span: 12, editable: true }),
      displayAction("markApproved", { span: 2 }),
      displayAction("markSpam", { span: 2, variant: "destructive" }),
    ]),
  ],
  // Root-level (view-less) actions: available in the header toolbar of this
  // collection's own Detail View, and inline above via `displayAction` — same
  // action, same execution, reused in both places without a `views` array.
  actions: [
    defineAction({
      name: "markApproved",
      label: "Approve",
      icon: "CheckCircle",
      type: "header",
      mutation: { status: "approved" },
    }),
    defineAction({
      name: "markSpam",
      label: "Mark as spam",
      icon: "Ban",
      type: "header",
      confirm: "Mark this comment as spam?",
      mutation: { status: "spam" },
    }),
  ],
  fields: [
    defineRelationshipField({
      name: "article",
      label: "Article",
      relationTo: "blog-articles",
      required: true,
    }),
    defineTextField({ name: "authorName", label: "Author name", required: true }),
    defineTextField({ name: "authorEmail", label: "Author email", type: "email" }),
    defineSelectField({
      name: "status",
      label: "Status",
      options: ["pending", "approved", "spam"],
      defaultValue: "approved",
    }),
    defineTextareaField({ name: "comment", label: "Comment", required: true }),
  ],
  initialData: [
    {
      id: "comm-1",
      article: "loxyv",
      authorName: "Sarah Jenkins",
      authorEmail: "sarah@example.com",
      status: "approved",
      comment: "Incredible insights on systemizing daily habits!",
    },
    {
      id: "comm-2",
      article: "loxyv",
      authorName: "Marcus Vance",
      authorEmail: "marcus@example.com",
      status: "approved",
      comment: "The done-list concept completely changed my morning routine.",
    },
    {
      id: "comm-3",
      article: "loxyv",
      authorName: "Elena Rostova",
      authorEmail: "elena@example.com",
      status: "approved",
      comment: "Bookmarked. Especially love the section on keeping promises to yourself.",
    },
    {
      id: "comm-4",
      article: "loxyv",
      authorName: "David Kim",
      authorEmail: "david@example.com",
      status: "pending",
      comment: "Are there printable checklist templates available?",
    },
    {
      id: "comm-5",
      article: "loxyv",
      authorName: "Chloe Bennett",
      authorEmail: "chloe@example.com",
      status: "approved",
      comment: "Super clear explanation. Setting up environment filters today.",
    },
    {
      id: "comm-6",
      article: "loxyv",
      authorName: "Alex Morgan",
      authorEmail: "alex@example.com",
      status: "approved",
      comment: "Great breakdown of compound daily actions.",
    },
    {
      id: "comm-7",
      article: "loxyv",
      authorName: "Liam O'Connor",
      authorEmail: "liam@example.com",
      status: "approved",
      comment: "Very helpful guide from Dr. Tomorrow!",
    },
    {
      id: "comm-8",
      article: "loxyv",
      authorName: "Sophia Zhang",
      authorEmail: "sophia@example.com",
      status: "approved",
      comment: "Shared this with my productivity group.",
    },
    {
      id: "comm-9",
      article: "loxyv",
      authorName: "Ethan Reed",
      authorEmail: "ethan@example.com",
      status: "pending",
      comment: "Any follow-up webinars on sleep optimization?",
    },
    {
      id: "comm-10",
      article: "loxyv",
      authorName: "Olivia Patel",
      authorEmail: "olivia@example.com",
      status: "approved",
      comment: "Loved the seven systems breakdown.",
    },
    {
      id: "comm-11",
      article: "loxyv",
      authorName: "Noah Campbell",
      authorEmail: "noah@example.com",
      status: "approved",
      comment: "This 11th comment triggers the load more button in the infinite join list!",
    },
    {
      id: "comm-12",
      article: "loxyv",
      authorName: "Emma Watson",
      authorEmail: "emma@example.com",
      status: "approved",
      comment: "12th comment verifying page 2 results.",
    },
    {
      id: "comm-13",
      article: "loxyv",
      authorName: "Lucas Grey",
      authorEmail: "lucas@example.com",
      status: "approved",
      comment: "13th comment testing drawer in-place editing.",
    },
    {
      id: "comm-14",
      article: "why-motivation-keeps-ghosting-you",
      authorName: "Maya Lin",
      authorEmail: "maya@example.com",
      status: "approved",
      comment: "The 2-minute starter ritual works wonders!",
    },
  ],
  access: {
    read: publicRead,
    create: publicRead,
    update: staffWrite,
    delete: adminOnly,
  },
}) satisfies CollectionConfig;

const BlogArticles = defineCollection({
  slug: "blog-articles",
  labels: { singular: "Blog article", plural: "Blog articles" },
  ai: {
    prompt:
      "Write actionable, high-conversion leadership articles. Structure with strong hooks, clear H2/H3 takeaways, and SEO meta summaries.",
  },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "slug", "date", "category", "readTime"],
    previewUrl: '"/blog/" + slug',
  },
  fields: [
    defineTextField({ name: "slug", label: "Slug", required: true, unique: true }),
    defineTextField({ name: "title", label: "Title", required: true }),
    defineSelectField({
      name: "category",
      label: "Category",
      options: blogContent.categories.filter((category) => category !== "All"),
      required: true,
    }),
    defineTextField({ name: "readTime", label: "Read time", required: true }),
    defineTextField({ name: "date", label: "Display date", required: true }),
    defineTextareaField({ name: "excerpt", label: "Excerpt", required: true }),
    { name: "body", label: "Body", type: "richText", required: true },
    ...defineTab({
      label: "Comments",
      fields: [
        defineJoinField({
          name: "comments",
          label: "Reader Comments",
          collection: "article-comments" as const,
          on: "article" as const,
          admin: {
            layout: "table",
            columns: ["authorName", "status", "comment"],
          },
        }),
      ],
    }),
  ],
  initialData: blogContent.articles.map(({ bodyHtml, ...article }) => ({
    id: article.slug,
    ...article,
    body: richTextFromHtml(bodyHtml),
  })),
  access: {
    read: publicRead,
    create: staffWrite,
    update: staffWrite,
    delete: adminOnly,
  },
}) satisfies CollectionConfig;

const AssessmentCategories = defineGlobal({
  slug: "assessment-categories",
  label: "Assessment categories",
  detail: [
    displayComputed("Total categories", "count(doc.categories)", { span: 6 }),
    displayComputed("Dummy stat", "'No data'", { span: 6 }),
    displayDivider({ spacing: "md" }),
    displayText("Category Breakdown", { variant: "heading" }),
    displayText("Review performance metrics and feedback across all categories.", { variant: "muted" }),

    displayRepeat(
      "categories",
      [
        displayField("key", { hideLabel: false, span: 4, display: "badge" }),
        // displayField("title", { span: 8 }),
        displayField("summary", { span: 12 }),
        displayField("range", { span: 12, label: "Range" }),
        displayField("strengths", { span: 12, label: "Strengths" }),
        displayField("growthOpportunities", { span: 12, label: "Growth Opportunities" }),
        displayField("recommendation", { span: 12, hideLabel: false }),
      ],
      {
        span: 12,
        layout: "cards",
        useAsTitle: "title",
        icon: "Folder",
      },
    ),
  ],
  fields: [
    {
      name: "categories",
      label: "Categories",
      type: "array",
      fields: [
        { name: "key", label: "Key", type: "text", required: true },
        { name: "title", label: "Title", type: "text", required: true },
        {
          name: "range",
          label: "Range",
          type: "array",
          fields: [{ name: "value", label: "Value", type: "number", required: true }],
        },
        { name: "summary", label: "Summary", type: "textarea", required: true },
        {
          name: "strengths",
          label: "Strengths",
          type: "array",
          fields: [{ name: "strength", label: "Strength", type: "text", required: true }],
        },
        {
          name: "growthOpportunities",
          label: "Growth opportunities",
          type: "array",
          fields: [{ name: "opportunity", label: "Opportunity", type: "text", required: true }],
        },
        { name: "recommendation", label: "Recommendation", type: "textarea", required: true },
      ],
    },
  ],
  initialData: {
    categories: Object.entries(sharedContent.categories).map(([key, category]) => ({
      key,
      ...category,
      range: category.range.map((value) => ({ value })),
      strengths: normalizeStringArray(category.strengths, "strength"),
      growthOpportunities: normalizeStringArray(category.growthOpportunities, "opportunity"),
    })),
  },
  access: {
    read: () => true,
    update: ({ user }) =>
      Boolean(user?.roles?.some((role) => role === "admin" || role === "editor" || role === "owner")),
  },
});

// ── Operational Views: Guest Responses ──────────────────────────────────────
// Exercises every view layout, action shape, and metric scenario from
// specs/TODO-2026-08-17/operational-views.md against real data.

const checkInAction = defineAction({
  name: "checkIn",
  label: "Check In",
  icon: "UserCheck",
  type: "row",
  confirm: "Confirm guest check-in at the door?",
  mutation: {
    checkedIn: true,
    checkedInAt: "now()",
  },
});

const undoCheckInAction = defineAction({
  name: "undoCheckIn",
  label: "Undo Check-In",
  icon: "UserX",
  type: "row",
  mutation: {
    checkedIn: false,
    checkedInAt: null,
  },
});

const assignTableAction = defineAction({
  name: "assignTable",
  label: "Assign Table",
  icon: "Table2",
  type: "row",
  fields: [
    defineNumberField({ name: "tableNumber", label: "Table Number", required: true }),
    defineTextField({ name: "notes", label: "Seating Notes" }),
  ],
  mutation: {
    tableNumber: "input.tableNumber",
    seatingNotes: "input.notes",
  },
});

const recordPaymentAction = defineAction({
  name: "recordPayment",
  label: "Record Payment",
  icon: "CreditCard",
  type: "row",
  fields: [
    defineSelectField({
      name: "asoebiStatus",
      label: "Payment Status",
      options: [
        { label: "Paid in Full", value: "paid" },
        { label: "Partially Paid", value: "partial" },
        { label: "Waived / Complimentary", value: "waived" },
      ],
      defaultValue: "paid",
      admin: {
        hooks: {
          onChange: ({ value, doc, setValue, siblingData, data }) => {
            const unitPrice = 25000;
            const quantity = Number(doc?.asoebiQuantity ?? data?.asoebiQuantity) || 1;
            const fullTotal = quantity * unitPrice;

            if (value === "paid") {
              setValue("amountPaid", fullTotal);
            } else if (value === "waived") {
              setValue("amountPaid", 0);
            }
          },
        },
      },
    }),
    defineNumberField({
      name: "amountPaid",
      label: "Amount Paid (NGN)",
      required: true,
      defaultValue: (context: {
        doc?: Record<string, any>;
        docs?: Record<string, any>[];
        user?: any;
        siblingData?: any;
        data?: any;
      }) => {
        const quantity = Number(context?.doc?.asoebiQuantity ?? context?.data?.asoebiQuantity) || 1;
        return quantity * 25000;
      },
      admin: {
        condition: "siblingData.asoebiStatus != 'waived'",
      },
    }),
    defineSelectField({
      name: "paymentMethod",
      label: "Payment Method",
      options: [
        { label: "Bank Transfer", value: "transfer" },
        { label: "POS / Card", value: "card" },
        { label: "Cash", value: "cash" },
      ],
      defaultValue: "transfer",
      admin: {
        condition: "siblingData.asoebiStatus != 'waived'",
      },
    }),
    defineTextField({
      name: "notes",
      label: "Payment Notes",
    }),
  ],
  mutation: {
    asoebiStatus: "input.asoebiStatus",
    asoebiAmountPaid: "input.amountPaid",
    asoebiPaymentMethod: "input.paymentMethod",
    asoebiPaidAt: "now()",
  },
});

const markCollectedAction = defineAction({
  name: "markCollected",
  label: "Mark Collected",
  icon: "PackageCheck",
  type: "row",
  mutation: {
    asoebiStatus: "collected",
    asoebiCollectedAt: "now()",
  },
});

const markSelectedPaidAction = defineAction({
  name: "markSelectedPaid",
  label: "Mark Paid",
  icon: "CreditCard",
  type: "bulk",
  mutation: {
    asoebiStatus: "paid",
    asoebiPaidAt: "now()",
  },
});

const sendReminderAction = defineAction({
  name: "sendReminder",
  label: "Send Reminders",
  icon: "BellRing",
  type: "header",
  confirm: "Send a payment reminder to everyone still in `requested`?",
  mutation: {
    remindedAt: "now()",
  },
});

const inDays = (days: number, hour = 15) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

const attendingGuestsView = defineView({
  slug: "attending-guests",
  label: "Attending Guests",
  icon: "UserCheck",
  layout: "table",
  groupBy: "tableNumber",
  filter: { attending: { equals: true } },
  columns: ["name", "email", "guestCount", "tableNumber", "checkedIn", "appointmentDate"],
  sort: { field: "name", direction: "asc" },
  actions: [
    checkInAction,
    undoCheckInAction,
    assignTableAction,
    recordPaymentAction,
    markSelectedPaidAction,
    sendReminderAction,
  ],
  metrics: [
    {
      label: "Attending Guests",
      description:
        "Everyone who said **yes**, counting each guest plus their plus-ones: `leads + plus-ones`. Follows the filters you have applied.",
      color: "purple",
      unit: "Headcount",
      scope: "filtered",
      aggregates: {
        leads: { count: "*", where: { attending: { equals: true } } },
        plusOnes: { sum: "guestCount", cast: "number", where: { attending: { equals: true } } },
      },
      expression: "aggregates.leads + aggregates.plusOnes",
      trend: {
        dateField: "appointmentDate",
        period: "previous_week",
      },
      subMetrics: [
        {
          label: "Leads",
          description: "Guests who replied yes, not counting their plus-ones.",
          aggregate: { count: "*", where: { attending: { equals: true } } },
          trend: { dateField: "appointmentDate", period: "previous_week" },
        },
        {
          label: "Plus-Ones",
          aggregate: { sum: "guestCount", cast: "number", where: { attending: { equals: true } } },
          trend: { dateField: "appointmentDate", period: "previous_week" },
        },
      ],
    },
    {
      label: "Door Check-In",
      color: "emerald",
      unit: "Checked In",
      scope: "view",
      aggregate: { count: "*", where: { attending: { equals: true }, checkedIn: { equals: true } } },
      trend: {
        dateField: "appointmentDate",
        period: "previous_day",
      },
      subMetrics: [
        {
          label: "Pending",
          aggregates: {
            totalAttending: { count: "*", where: { attending: { equals: true } } },
            totalCheckedIn: { count: "*", where: { attending: { equals: true }, checkedIn: { equals: true } } },
          },
          expression: "aggregates.totalAttending - aggregates.totalCheckedIn",
          trend: {
            dateField: "appointmentDate",
            period: "previous_day",
            invertColors: true,
          },
        },
        {
          label: "Rate",
          aggregates: {
            totalAttending: { count: "*", where: { attending: { equals: true } } },
            totalCheckedIn: { count: "*", where: { attending: { equals: true }, checkedIn: { equals: true } } },
          },
          expression: "math.round((aggregates.totalCheckedIn / aggregates.totalAttending) * 100, 0)",
          format: "percent",
        },
      ],
    },
    {
      label: "{{group.label}} Tastings",
      color: "cyan",
      unit: "Bookings",
      groupBy: {
        field: "appointmentDate",
        bucket: "day",
        limit: 5,
        orderBy: "desc",
      },
      aggregate: { count: "*" },
    },
    {
      label: "Asoebi Status",
      color: "amber",
      unit: "Orders",
      aggregate: { count: "*", where: { asoebi: { equals: true } } },
      subMetrics: [
        {
          groupBy: "asoebiStatus",
          label: "{{group.label}}",
          aggregate: { count: "*" },
        },
      ],
    },
  ],
});

const asoebiPipelineView = defineKanbanView({
  slug: "asoebi-pipeline",
  label: "Asoebi Fulfillment",
  icon: "Shirt",
  layout: "kanban",
  filter: {
    AND: [{ asoebi: { equals: true } }, { asoebiSize: { in: ["M", "L", "XL", "XXL"] } }],
  },
  groupBy: "asoebiStatus",
  columns: ["name", "asoebiSize", "asoebiQuantity"],
  actions: [recordPaymentAction, markCollectedAction],
  metrics: [
    {
      label: "Total Orders",
      description:
        "Outfits requested for the family fabric. See the [ordering guide](https://example.com/asoebi) for how orders move to *ready*.",
      color: "purple",
      unit: "Outfits",
      aggregate: { count: "*", where: { asoebi: { equals: true } } },
      trend: {
        dateField: "appointmentDate",
        period: "previous_week",
      },
      subMetrics: [
        { label: "Requested", aggregate: { count: "*", where: { asoebiStatus: { equals: "requested" } } } },
        { label: "Ready", aggregate: { count: "*", where: { asoebiStatus: { equals: "ready" } } } },
      ],
    },
    {
      label: "Weekly Orders ({{group.label}})",
      color: "amber",
      groupBy: {
        field: "appointmentDate",
        bucket: "week",
        limit: 4,
        orderBy: "desc",
      },
      aggregate: { count: "*" },
    },
    {
      label: "Paid & Collected",
      color: "emerald",
      unit: "Completed",
      aggregate: {
        count: "*",
        where: { asoebiStatus: { in: ["paid", "collected"] } },
      },
      trend: {
        dateField: "appointmentDate",
        period: "previous_week",
      },
      subMetrics: [
        { label: "Paid", aggregate: { count: "*", where: { asoebiStatus: { equals: "paid" } } } },
        { label: "Collected", aggregate: { count: "*", where: { asoebiStatus: { equals: "collected" } } } },
      ],
    },
    {
      label: "Asoebi Revenue",
      color: "rose",
      format: "currency",
      currency: "NGN",
      aggregate: {
        sum: "asoebiQuantity",
        cast: "number",
        where: { asoebiStatus: { in: ["paid", "collected"] } },
      },
      transform: "value * 25000",
      trend: {
        dateField: "appointmentDate",
        period: "previous_week",
      },
      subMetrics: [
        {
          label: "Total Units",
          aggregate: { sum: "asoebiQuantity", cast: "number", where: { asoebi: { equals: true } } },
        },
        {
          label: "Price / Unit",
          format: "currency",
          currency: "NGN",
          aggregate: { count: "*" },
          transform: "25000",
        },
      ],
    },
  ],
});

const tastingScheduleView = defineView({
  slug: "tasting-schedule",
  label: "Tasting Schedule",
  icon: "Calendar",
  layout: "calendar",
  dateField: "appointmentDate",
  columns: ["name", "guestCount", "asoebiSize"],
  actions: [assignTableAction],
  metrics: [
    {
      label: "{{group.label}} Tastings",
      color: "indigo",
      groupBy: {
        field: "appointmentDate",
        bucket: "day",
        limit: 5,
        orderBy: "asc",
      },
      aggregate: { count: "*" },
    },
    {
      label: "Total Bookings",
      color: "emerald",
      aggregate: { count: "*", where: { appointmentDate: { exists: true } } },
      trend: {
        dateField: "appointmentDate",
        period: "previous_week",
      },
      subMetrics: [
        {
          label: "{{group.label}} Status",
          groupBy: "asoebiStatus",
          aggregate: { count: "*" },
        },
      ],
    },
  ],
});

// A custom layout: Dyrected keeps the header, KPI cards, search, filters, pagination
// and action dialogs; `src/admin-components/seating-chart.tsx` draws the documents.
// `component` is a key registered in `src/app/admin/admin-client.tsx`.
const seatingChartView = defineView({
  slug: "seating-chart",
  label: "Seating Chart",
  icon: "Armchair",
  layout: "custom",
  component: "guest-responses.seatingChart",
  options: { tableField: "tableNumber" },
  data: { fetchAll: true },
  filter: { attending: { equals: true } },
  actions: [checkInAction, undoCheckInAction],
  components: { beforeViewContent: ["guestHeadcount"] },
  metrics: [
    {
      label: "Seated Guests",
      color: "emerald",
      unit: "Guests",
      scope: "filtered",
      aggregate: { count: "*", where: { tableNumber: { exists: true } } },
    },
  ],
});

const guestDirectoryView = defineView({
  slug: "guest-directory",
  label: "Guest Directory",
  icon: "LayoutGrid",
  layout: "cards",
  columns: ["name", "email", "attending", "asoebiSize", "tableNumber", "appointmentDate"],
  actions: [checkInAction],
  metrics: [
    {
      groupBy: {
        field: "appointmentDate",
        bucket: "day",
        limit: 4,
        orderBy: "desc",
      },
      label: "Tasting ({{group.label}})",
      color: "purple",
      unit: "Guests",
      aggregate: { count: "*" },
      subMetrics: [
        { label: "Paid", aggregate: { count: "*", where: { asoebiStatus: { in: ["paid", "collected"] } } } },
        { label: "Pending", aggregate: { count: "*", where: { asoebiStatus: { equals: "requested" } } } },
      ],
    },
    {
      label: "All Responses",
      color: "blue",
      unit: "Submissions",
      aggregate: { count: "*" },
      trend: {
        dateField: "appointmentDate",
        period: "previous_month",
      },
      subMetrics: [
        {
          label: "Attending",
          aggregate: { count: "*", where: { attending: { equals: true } } },
          trend: { dateField: "appointmentDate", period: "previous_month" },
        },
        {
          label: "Declined",
          aggregate: { count: "*", where: { attending: { equals: false } } },
          trend: { dateField: "appointmentDate", period: "previous_month", invertColors: true },
        },
      ],
    },
  ],
  features: {
    view: false,
    delete: false,
    edit: false,
    duplicate: false,
  },
});

const GuestResponses = defineCollection({
  slug: "guest-responses",
  labels: { singular: "Guest response", plural: "Guest Responses" },
  admin: {
    useAsTitle: "name",
    icon: "Users",
    hidden: true,
    components: {
      // A walk-in desk form instead of the full RSVP form when creating.
      createForm: "guest-responses.walkIn",
      // The default form plus an arrival card when editing.
      editForm: "guest-responses.edit",
      // `createForm` keeps Dyrected's header (back button, title); the form owns its own actions.
      formShell: "header",
    },
  },
  fields: [
    defineTextField({ name: "name", label: "Full Name", required: true, promoted: true }),
    defineTextField({ name: "email", label: "Email", promoted: true }),
    defineTextField({ name: "avatar", label: "Photo / Avatar URL" }),
    defineBooleanField({ name: "attending", label: "Attending", promoted: true }),
    defineNumberField({ name: "guestCount", label: "Plus-Ones", defaultValue: 0, promoted: true }),
    defineNumberField({ name: "tableNumber", label: "Table Number", promoted: true }),
    defineBooleanField({ name: "checkedIn", label: "Checked In", defaultValue: false, promoted: true }),
    defineDateTimeField({ name: "checkedInAt", label: "Checked In At", promoted: true }),

    // Asoebi (outfit) details
    defineBooleanField({ name: "asoebi", label: "Wants Asoebi", promoted: true }),
    defineSelectField({
      name: "asoebiStatus",
      label: "Asoebi Status",
      options: [
        { label: "Requested", value: "requested" },
        { label: "Paid in Full", value: "paid" },
        { label: "Partially Paid", value: "partial" },
        { label: "Waived / Complimentary", value: "waived" },
        { label: "Collected", value: "collected" },
      ],
      defaultValue: "requested",
      promoted: true,
      admin: {
        hooks: {
          onChange: ({ value, siblingData, setValue }) => {
            const quantity = Number(siblingData?.asoebiQuantity) || 1;
            const fullPrice = quantity * 25000;
            if (value === "paid" || value === "collected") {
              setValue("asoebiAmountPaid", fullPrice);
            } else if (value === "requested" || value === "waived") {
              setValue("asoebiAmountPaid", 0);
            }
          },
        },
      },
    }),
    defineSelectField({
      name: "asoebiSize",
      label: "Asoebi Size",
      options: ["S", "M", "L", "XL", "XXL"],
    }),
    defineNumberField({
      name: "asoebiQuantity",
      label: "Quantity",
      defaultValue: 1,
      admin: {
        hooks: {
          onChange: ({ value, siblingData, setValue }) => {
            const quantity = Number(value) || 1;
            const fullPrice = quantity * 25000;
            const status = siblingData?.asoebiStatus;
            if (status === "paid" || status === "collected") {
              setValue("asoebiAmountPaid", fullPrice);
            }
          },
        },
      },
    }),
    defineNumberField({ name: "asoebiAmountPaid", label: "Amount Paid (NGN)", defaultValue: 0, promoted: true }),
    defineSelectField({
      name: "asoebiPaymentMethod",
      label: "Payment Method",
      options: ["transfer", "card", "cash"],
    }),
    defineDateTimeField({ name: "asoebiPaidAt", label: "Paid At" }),

    // Appointments & notes
    defineDateTimeField({ name: "appointmentDate", label: "Tasting Date" }),
    defineTextareaField({ name: "wellWishes", label: "Well Wishes" }),
  ],
  views: [attendingGuestsView, asoebiPipelineView, tastingScheduleView, guestDirectoryView, seatingChartView],
  initialData: [
    {
      name: "Tunde Bakare",
      email: "tunde@example.com",
      attending: true,
      guestCount: 2,
      checkedIn: false,
      asoebi: true,
      asoebiStatus: "requested",
      asoebiSize: "L",
      asoebiQuantity: 1,
      appointmentDate: inDays(0, 10),
      wellWishes: "Congratulations!",
    },
    {
      name: "Amaka Obi",
      email: "amaka@example.com",
      attending: true,
      guestCount: 1,
      tableNumber: 3,
      checkedIn: true,
      asoebi: true,
      asoebiStatus: "paid",
      asoebiSize: "M",
      asoebiQuantity: 2,
      appointmentDate: inDays(0, 14),
      wellWishes: "Wishing you both forever joy.",
    },
    {
      name: "Sade Adu",
      email: "sade@example.com",
      attending: true,
      guestCount: 0,
      tableNumber: 5,
      checkedIn: false,
      asoebi: true,
      asoebiStatus: "paid",
      asoebiSize: "S",
      asoebiQuantity: 1,
      appointmentDate: inDays(-1, 11),
      wellWishes: "",
    },
    {
      name: "Femi Kuti",
      email: "femi@example.com",
      attending: true,
      guestCount: 3,
      checkedIn: true,
      asoebi: true,
      asoebiStatus: "collected",
      asoebiSize: "XL",
      asoebiQuantity: 1,
      appointmentDate: inDays(-1, 15),
      wellWishes: "Two become one!",
    },
    {
      name: "Bisi Johnson",
      email: "bisi@example.com",
      attending: true,
      guestCount: 1,
      checkedIn: false,
      asoebi: false,
      asoebiStatus: null,
      asoebiSize: null,
      asoebiQuantity: 0,
      appointmentDate: inDays(-2, 10),
      wellWishes: "",
    },
    {
      name: "Kelechi Nwosu",
      email: "kelechi@example.com",
      attending: false,
      guestCount: 0,
      checkedIn: false,
      asoebi: true,
      asoebiStatus: "requested",
      asoebiSize: "XXL",
      asoebiQuantity: 1,
      appointmentDate: inDays(-7, 10),
      wellWishes: "Sorry to miss it.",
    },
    {
      name: "Ngozi Eze",
      email: "ngozi@example.com",
      attending: true,
      guestCount: 2,
      tableNumber: 3,
      checkedIn: true,
      asoebi: true,
      asoebiStatus: "requested",
      asoebiSize: "M",
      asoebiQuantity: 2,
      appointmentDate: inDays(-7, 14),
      wellWishes: "",
    },
    {
      name: "Dapo Ogunlesi",
      email: "dapo@example.com",
      attending: false,
      guestCount: 0,
      checkedIn: false,
      asoebi: false,
      asoebiStatus: null,
      asoebiSize: null,
      asoebiQuantity: 0,
      appointmentDate: inDays(-8, 11),
      wellWishes: "",
    },
    {
      name: "Saheed Bakare",
      email: "saheed@example.com",
      attending: true,
      guestCount: 2,
      checkedIn: false,
      asoebi: true,
      asoebiStatus: "requested",
      asoebiSize: "L",
      asoebiQuantity: 1,
      appointmentDate: inDays(1, 11),
      wellWishes: "Congratulations!",
    },
    {
      name: "Chichi Obi",
      email: "chichi@example.com",
      attending: true,
      guestCount: 1,
      tableNumber: 3,
      checkedIn: true,
      asoebi: true,
      asoebiStatus: "paid",
      asoebiSize: "M",
      asoebiQuantity: 2,
      appointmentDate: inDays(2, 14),
      wellWishes: "Wishing you both forever joy.",
    },
    {
      name: "Bolu Adu",
      email: "bolu@example.com",
      attending: true,
      guestCount: 0,
      tableNumber: 5,
      checkedIn: false,
      asoebi: true,
      asoebiStatus: "paid",
      asoebiSize: "S",
      asoebiQuantity: 1,
      appointmentDate: inDays(4, 15),
      wellWishes: "",
    },
    {
      name: "Abiola Kuti",
      email: "abiola@example.com",
      attending: true,
      guestCount: 3,
      checkedIn: false,
      asoebi: true,
      asoebiStatus: "collected",
      asoebiSize: "XL",
      asoebiQuantity: 1,
      appointmentDate: inDays(6, 13),
      wellWishes: "Two become one!",
    },
    {
      name: "Sarah Johnson",
      email: "sarah@example.com",
      attending: true,
      guestCount: 1,
      checkedIn: false,
      asoebi: false,
      asoebiStatus: null,
      asoebiSize: null,
      asoebiQuantity: 0,
      appointmentDate: inDays(0, 16),
      wellWishes: "",
    },
    {
      name: "Maureen Nwosu",
      email: "maureen@example.com",
      attending: false,
      guestCount: 0,
      checkedIn: false,
      asoebi: true,
      asoebiStatus: "requested",
      asoebiSize: "XXL",
      asoebiQuantity: 1,
      appointmentDate: inDays(-1, 16),
      wellWishes: "Sorry to miss it.",
    },
    {
      name: "Frannie Eze",
      email: "frannie@example.com",
      attending: true,
      guestCount: 2,
      tableNumber: 3,
      checkedIn: true,
      asoebi: true,
      asoebiStatus: "requested",
      asoebiSize: "M",
      asoebiQuantity: 2,
      appointmentDate: inDays(9, 16),
      wellWishes: "",
    },
    {
      name: "Mary Ogunlesi",
      email: "mary@example.com",
      attending: false,
      guestCount: 0,
      checkedIn: false,
      asoebi: false,
      asoebiStatus: null,
      asoebiSize: null,
      asoebiQuantity: 0,
      appointmentDate: inDays(-15, 12),
      wellWishes: "",
    },
  ],
  access: {
    read: publicRead,
    create: publicRead,
    update: publicRead, // staffWrite,
    delete: adminOnly,
  },
});

export default defineConfig({
  // Queues messages in an Outbox and sends them from a scheduled task. A webhook needs no provider
  // account, so it is the easiest channel to try: point it at any URL that accepts a POST.
  plugins: [
    // Registers forms before notifications so rules can watch `form-builder_submissions`.
    formBuilderPlugin(),
    // Adds SEO and social fields to pages, with a live Google, X and LinkedIn preview in the editor.
    seoPlugin(seoOptions),
    notificationsPlugin({
      webhook: { url: process.env.NOTIFICATIONS_WEBHOOK_URL ?? "http://localhost:4010/hook", secret: "example-signing-secret" },
    }),
  ],
  db: postgresAdapter({
    url: process.env.DATABASE_URL as string,
  }),
  admin: {
    branding: {
      // One name for the tab title, sign-in screens, sidebar, emails and API docs.
      appName: "Future You Coaching",
      logo: "/favicon.svg",
      hidePoweredBy: true,
      // Two brand colours: the primary fills actions and the active menu item, the accent
      // carries the sidebar and links. Remove these lines to see the default look.
      primaryColor: "#e11d48", // rose
      accentColor: "#0f766e", // teal
      sidebar: "tinted",
      radius: "xl",
      density: "spacious",
    },
    strings: {
      "auth.signIn.title": "Welcome to {appName}",
      "auth.signIn.subtitle": "Sign in to manage your coaching site.",
    },
    navigation: [
      // 1. Multi-view Operational Workspace:
      // Demonstrates custom group icon ("Briefcase"), subviews with accordion chevrons,
      // and live badge counting attending guests.
      defineWorkspace({
        slug: "guest-operations",
        label: "Guest Operations",
        icon: "Users",
        group: { name: "Operations", icon: "Briefcase", defaultExpanded: true, order: 10 },
        badge: {
          aggregate: {
            collection: "guest-responses",
            where: { attending: { equals: true } },
          },
          variant: "default",
        },
        views: [
          { ...attendingGuestsView, collection: "guest-responses" },
          { ...asoebiPipelineView, collection: "guest-responses" },
          { ...tastingScheduleView, collection: "guest-responses" },
          { ...guestDirectoryView, collection: "guest-responses" },
          { ...seatingChartView, collection: "guest-responses" },
        ],
        order: 1,
      }),

      // 2. Single-view Operational Workspace:
      // Demonstrates Phase 2 Smart Single-View Accordion: because there is only 1 view,
      // it renders cleanly as a direct clickable nav link WITHOUT an accordion chevron,
      // and has a live warning badge for guests awaiting door check-in.
      defineWorkspace({
        slug: "door-checkin",
        label: "Door Check-In",
        icon: "UserCheck",
        group: "Operations",
        badge: {
          aggregate: {
            collection: "guest-responses",
            where: { attending: { equals: true }, checkedIn: { equals: false } },
          },
          variant: "warning",
        },
        views: [
          {
            ...attendingGuestsView,
            collection: "guest-responses",
            label: "Check-In Roster",
          },
        ],
        order: 2,
      }),

      // 3. Custom Admin Page: Executive Operations Hub
      definePage({
        slug: "executive-hub",
        label: "Executive Hub",
        icon: "Sparkles",
        group: "Operations",
        order: 3,
        component: "ops.executiveHub",
        options: {
          refreshInterval: 10000,
        },
      }),

      // A task page that reads and writes through the admin's own client.
      definePage({
        slug: "check-in-station",
        label: "Check-in Station",
        icon: "ScanSearch",
        group: "Operations",
        order: 4,
        component: "ops.checkInStation",
        layout: "contained",
      }),

      // 4. Content Group: with FileText icon, sparse ordering, and badge counters
      defineWorkspace({
        collection: "blog-articles",
        group: { name: "Content", icon: "FileText", defaultExpanded: true, order: 20 },
        order: 1,
        badge: {
          aggregate: {
            collection: "blog-articles",
          },
          variant: "info",
        },
      }),
      defineWorkspace({
        collection: "article-comments",
        group: "Content",
        order: 2,
      }),
      defineWorkspace({
        collection: "pages",
        group: "Content",
        order: 3,
      }),
      defineWorkspace({
        collection: "services",
        group: "Content",
        order: 4,
      }),
      defineWorkspace({
        collection: "media",
        group: "Content",
        order: 5,
      }),

      // 5. Settings Group: with Settings icon, collapsed by default
      defineWorkspace({
        global: "site-settings",
        group: { name: "Settings", icon: "Settings", order: 30 },
        order: 1,
      }),
      defineWorkspace({
        global: "assessment-categories",
        group: "Settings",
        order: 2,
      }),
      defineWorkspace({
        collection: "__admins",
        label: "Administrators",
        icon: "Shield",
        group: "Settings",
        order: 3,
      }),
    ],
  },
  storage: new CloudinaryStorageAdapter({
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || "mock_name",
    apiKey: process.env.CLOUDINARY_API_KEY || "mock_key",
    apiSecret: process.env.CLOUDINARY_API_SECRET || "mock_secret",
  }),
  adminAuth: {
    mode: "local",
    collectionSlug: "__admins",
    providers: [],
  },
  email: {
    async send(args) {
      console.log("send email", args);
      // TODO: send email
    },
    from: "noreply@example.com",
    adminEditable: true, // <--- activates database-backed template management
  },
  // @ts-expect-error TypeScript readonly inference limitation with nested fields
  collections: [Admins, Media, Pages, Services, BlogArticles, ArticleComments, GuestResponses],
  globals: [SiteSettings, AssessmentCategories],
  ai: {
    systemPrompt:
      "You are the AI editorial and strategy assistant for Future You Coaching — an executive leadership and professional development coaching practice. Tone is warm, authoritative, and focused on career transformation. You communicate with coaches, editors, and site owners in natural, non-technical language. Never mention databases, internal IDs, code, or technical CMS structures unless explicitly asked by a developer.",
    provider: "agentrouter",
    model: "deepseek-v4-flash", // Available high-speed model with native tool-calling on AgentRouter
    maxSteps: 5,
    maxRetries: 3,
    tools: {
      checkBookingAvailability: {
        description: "Check available consultation slots for future coaching sessions",
        parameters: z.object({
          date: z.string().describe("Target date in YYYY-MM-DD format"),
        }),
        execute: async ({ date }: { date: string }) => {
          return {
            date,
            availableSlots: ["09:00 AM", "01:00 PM", "04:30 PM"],
            timezone: "UTC",
          };
        },
      },
    },
  },
});
