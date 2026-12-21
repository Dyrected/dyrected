import type { PluginBaseOptions } from "@dyrected/core";

/** How one collection's documents become pages on your site. */
export interface SeoCollectionOptions {
  /**
   * Where a document lives on your site. `{slug}`, `{id}` and any other top-level text field of the document
   * can be used, for example `"/blog/{slug}"`.
   * @default "/{slug}"
   */
  path?: string;
  /** The `slug` of the document that is your home page. It is served at `/` instead of at `path`, for example `"home"`. */
  homeSlug?: string;
  /**
   * What kind of page this is, for structured data. Use `"Article"`, `"BlogPosting"` or `"NewsArticle"` for
   * written content and `"WebPage"` for everything else.
   * @default "WebPage"
   */
  schema?: "WebPage" | "Article" | "BlogPosting" | "NewsArticle";
  /** The field that names the author: text, or a related document with a `name`. Used for articles. */
  authorField?: string;
  /** The field with the publish date. Used for articles. @default "createdAt" */
  publishedField?: string;
  /** The field with the last change date. Used for articles. @default "updatedAt" */
  modifiedField?: string;
  /** Write a breadcrumb trail from the page's path. @default true */
  breadcrumbs?: boolean;
  /** The field that holds the page title, used when the editor leaves the SEO title empty. @default "title" */
  titleField?: string;
  /** The field that holds a summary, used when the editor leaves the SEO description empty. */
  descriptionField?: string;
  /** The image field used when the editor sets no social image. */
  imageField?: string;
}

export interface SeoOptions extends PluginBaseOptions {
  /** The address of your public site with no trailing slash, for example `"https://example.com"`. */
  siteUrl: string;
  /** Your site's name. It is added to page titles and shown in social previews. */
  siteName?: string;
  /**
   * How a page title is written. `%s` is the page's own title.
   * @default "%s | <siteName>" when `siteName` is set, otherwise "%s"
   */
  titleTemplate?: string;
  /**
   * The collections that get SEO fields. A list of slugs uses the defaults for each; an object sets them per
   * collection.
   * @example ["pages", "posts"]
   * @example { pages: { path: "/{slug}" }, posts: { path: "/blog/{slug}", descriptionField: "excerpt" } }
   */
  collections: string[] | Record<string, SeoCollectionOptions>;
  /** The collection social images are picked from. @default "media" */
  mediaCollection?: string;
  /** What robots.txt says. See {@link buildRobotsTxt}. */
  robots?: RobotsOptions;
  /**
   * Whether search engines may index this site. `"production"` (the default) allows it only when the site runs
   * in production, so a local, preview or staging site is never indexed by accident. It reads `VERCEL_ENV`
   * when that is set, and `NODE_ENV` otherwise. Set `true` to always allow it, or `false` to never allow it.
   * @default "production"
   */
  indexable?: boolean | "production";
  /**
   * Adds a global named `seo_settings` where editors set the site's defaults: name, title template, default
   * description and share image, X handle, a "block search engines" switch, robots rules and organisation
   * details. Set `false` to keep every setting in code.
   * @default true
   */
  settings?: boolean;
  /**
   * Who may change the site settings, as an access expression. Everyone can read them, because your site does.
   * @default "user != null"
   */
  settingsAccess?: string;
}

/** One set of rules for the crawlers named in `userAgent`. */
export interface RobotsGroup {
  /** The crawler or crawlers this applies to, for example `"GPTBot"` or `"*"` for all of them. */
  userAgent: string | string[];
  /** Paths the crawler may fetch. Leave out to allow everything not disallowed. */
  allow?: string[];
  /** Paths the crawler must stay out of. `"/"` blocks the whole site. */
  disallow?: string[];
}

export interface RobotsOptions {
  /** Paths every crawler should stay out of, for example `["/admin", "/preview"]`. */
  disallow?: string[];
  /** Paths every crawler may fetch, for example to open one folder inside a disallowed one. */
  allow?: string[];
  /** Block every crawler. Use it for a staging site. @default false */
  blockAll?: boolean;
  /** Block the well-known AI training and search crawlers listed in {@link AI_CRAWLERS}. @default false */
  blockAiCrawlers?: boolean;
  /** Extra rules for named crawlers. They are written after the rules for everyone else. */
  groups?: RobotsGroup[];
}

/** What an editor saved in a document's `seo` group. */
export interface SeoValue {
  metaTitle?: string;
  metaDescription?: string;
  image?: string | { url?: string } | null;
  canonicalUrl?: string;
  noindex?: boolean;
}

/** The finished metadata for one page. */
export interface ResolvedSeo {
  /** The title with the site template applied. */
  title: string;
  /** The page's own title, before the template. */
  pageTitle: string;
  description: string;
  /** Absolute address of the page. */
  url: string;
  /** Absolute address of the social image, if there is one. */
  image?: string;
  siteName?: string;
  noindex: boolean;
  /** The site's X account, from the site settings. */
  twitterSite?: string;
}

export interface SitemapEntry {
  url: string;
  lastModified?: string;
}

/** What the editor's preview needs to know, passed to it on the preview field's `admin.seo`. */
export interface PreviewSettings extends Pick<SeoOptions, "siteUrl" | "siteName" | "titleTemplate"> {
  collection: SeoCollectionOptions;
}

/** A row in a list of plain text values, as the admin stores it. */
export interface SettingsRow {
  path?: string;
  url?: string;
}

/**
 * What editors saved in the `seo_settings` global. Fetch it once with `loadSeoSettings` and pass it to the
 * `createSeo` methods. Every value is optional, and a missing one falls back to your code options.
 */
export interface SeoSettings {
  siteName?: string;
  /** How titles are written. `%s` is the page's own title. */
  titleTemplate?: string;
  /** Used for a page that has no description of its own. */
  defaultDescription?: string;
  /** Used for a page that has no social image of its own. Fetch the global with `depth: 1`. */
  defaultImage?: string | { url?: string } | null;
  /** The site's X account, for example `"@acme"`. */
  twitterHandle?: string;
  /** Keeps the whole site out of search engines, on top of the `indexable` option. */
  blockSearchEngines?: boolean;
  /** Paths every crawler should stay out of. */
  disallow?: SettingsRow[];
  blockAiCrawlers?: boolean;
  organization?: {
    name?: string;
    logo?: string | { url?: string } | null;
    /** Profile addresses for the organisation, such as its LinkedIn and X pages. */
    sameAs?: SettingsRow[];
  };
}

/** Extra things a page can pass to the `createSeo` methods. */
export interface SeoContext {
  /** What editors saved in the `seo_settings` global. See `loadSeoSettings`. */
  settings?: SeoSettings | null;
}
