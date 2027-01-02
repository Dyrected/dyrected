/** Checks that need only the loaded config, this machine's environment and, where noted, its database. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { compileNavigation, type DyrectedConfig } from "@dyrected/core";
import type { DoctorFinding } from "./report.js";

type AnyField = { name?: string; type?: string; fields?: AnyField[]; blocks?: Array<{ slug: string; fields?: AnyField[] }> };
type Entity = { slug: string; fields?: AnyField[]; access?: unknown; auth?: unknown };

/** Each secret a plugin declares, with the plugins that read it. */
export function declaredSecrets(config: DyrectedConfig): Map<string, string[]> {
  const secrets = new Map<string, string[]>();
  for (const plugin of config.pluginState?.plugins ?? []) {
    for (const name of plugin.permissions?.secrets ?? []) secrets.set(name, [...(secrets.get(name) ?? []), plugin.name]);
  }
  return secrets;
}

const readBy = (plugins: string[]) => `the ${plugins.join(" and ")} ${plugins.length === 1 ? "plugin" : "plugins"}`;

/** A project whose database, storage and email Dyrected Cloud supplies. */
export function isCloudProject(config: DyrectedConfig, env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.DYRECTED_PROJECT_ID || env.DYRECTED_SITE_ID) && !config.db;
}

export async function checkLocalSecrets(config: DyrectedConfig, env: NodeJS.ProcessEnv = process.env): Promise<DoctorFinding[]> {
  const findings: DoctorFinding[] = [];
  for (const [name, plugins] of declaredSecrets(config)) {
    // The same order a running app looks them up in.
    const value = (await config.secrets?.resolve(name)) || env[name];
    findings.push(
      value
        ? { id: "secrets.local", level: "pass", area: "secrets", message: `${name} is set on this machine.` }
        : {
            id: "secrets.local-missing",
            level: "warning",
            area: "secrets",
            message: `${name} is not set on this machine, and ${readBy(plugins)} needs it.`,
            fix: `Add ${name}=<value> to .env. For a random value: openssl rand -hex 32`,
          },
    );
  }
  return findings;
}

/** A code channel counts only for its own kind, so look for one that sends email. */
function hasEmailChannel(options: Record<string, unknown>): boolean {
  const email = options.email;
  return Array.isArray(email) ? email.length > 0 : Boolean(email);
}

/** Rules that send email while nothing can send it, and account emails with no provider. */
export async function checkEmail(config: DyrectedConfig, env: NodeJS.ProcessEnv = process.env): Promise<DoctorFinding[]> {
  const findings: DoctorFinding[] = [];

  const notifications = (config.plugins ?? []).find((plugin) => plugin.name === "notifications");
  if (notifications) {
    const options = (notifications.pluginOptions ?? {}) as Record<string, unknown>;
    if (!hasEmailChannel(options)) {
      const rules = ((options.notify as Array<{ name?: string; channel?: string }>) ?? [])
        .filter((rule) => rule.channel === "email")
        .map((rule) => rule.name ?? "unnamed rule");
      let stored = false;
      if (config.db) {
        try {
          const channels = await config.db.find({ collection: "notifications_channels", limit: 100 });
          stored = channels.docs.some((channel: any) => channel.channel === "email" && channel.enabled !== false);
          const saved = await config.db.find({ collection: "notifications_rules", limit: 500 });
          rules.push(
            ...saved.docs
              .filter((rule: any) => rule.channel === "email" && rule.enabled !== false)
              .map((rule: any) => String(rule.name)),
          );
        } catch {
          // The tables do not exist until the app has run once; the rules in code are still checked.
        }
      }
      if (rules.length > 0 && !stored) {
        findings.push({
          id: "email.not-connected",
          level: "warning",
          area: "email",
          message: `These rules send email, but no email channel is connected here: ${rules.join(", ")}.`,
          fix: "Set `email` in notificationsPlugin(), for example { from, apiKey: process.env.RESEND_API_KEY }, or connect one in the admin under Notifications, Channels.",
        });
      }
    }
  }

  if (!config.email && !isCloudProject(config, env) && (config.collections ?? []).some((collection: any) => collection.auth)) {
    findings.push({
      id: "email.account-emails",
      level: "advice",
      area: "email",
      message: "`email` is not set, so invite and password reset emails cannot be sent in production.",
      fix: "Set `email: { from, send }` in dyrected.config.ts.",
    });
  }
  return findings;
}

/** With external sign-in and pre-provisioning, the first admin record can only be made with the setup token. */
export function checkAdminAuth(config: DyrectedConfig, env: NodeJS.ProcessEnv = process.env): DoctorFinding[] {
  const { adminAuth } = config;
  if (adminAuth?.mode !== "external") return [];
  const providers = adminAuth.providers ?? [];
  const onlyExisting =
    adminAuth.provisioningMode === "preprovisioned_only" ||
    (providers.length > 0 && providers.every((provider) => provider.allowJitProvisioning === false));
  if (!onlyExisting) return [];
  if (env.DYRECTED_SETUP_TOKEN?.trim()) return [];
  return [
    {
      id: "auth.external-first-admin",
      level: "advice",
      area: "auth",
      message: "Only existing admins can sign in, and first-user is closed without DYRECTED_SETUP_TOKEN.",
      fix: "If no admin record exists yet, set DYRECTED_SETUP_TOKEN on the server and send it as setupToken to first-user.",
    },
  ];
}

/** Menu entries that point at a collection or global the config does not have. */
export function checkNavigation(config: DyrectedConfig): DoctorFinding[] {
  const collections = new Set((config.collections ?? []).map((collection) => collection.slug));
  const globals = new Set((config.globals ?? []).map((global) => global.slug));
  const findings: DoctorFinding[] = [];
  for (const item of config.admin?.navigation ?? []) {
    const missing = [
      ...[item.collection, item.addToCollection].filter((slug) => slug && !collections.has(slug)).map((slug) => ["collection", slug]),
      ...[item.global].filter((slug) => slug && !globals.has(slug)).map((slug) => ["global", slug]),
    ];
    for (const [kind, slug] of missing) {
      findings.push({
        id: "navigation.unknown-target",
        level: "warning",
        area: "navigation",
        message: `An entry in admin.navigation points at the ${kind} "${slug}", which does not exist.`,
        fix: `Correct the slug in admin.navigation, or add the "${slug}" ${kind} to your config.`,
      });
    }
  }
  return findings;
}

/** The slugs the menu should show, to compare with what a server returns. */
export function navigationSlugs(config: DyrectedConfig): string[] {
  const tree = compileNavigation(config);
  return [...tree.groups.flatMap((group) => group.items), ...tree.ungrouped].map((item) => item.slug);
}

const IMAGE_NAME = /(image|photo|picture|avatar|logo|thumbnail|cover)(url|src)?$/i;
const ICON_NAME = /^(.*_)?icon(name)?$/i;
const COLOR_NAME = /^(.*[_-])?(accent|colou?r)(colou?r)?$/i;
const EMAIL_NAME = /^(.*[_-])?(contact|support|replyto|notify|sender|from|to)?email(address)?$/i;
const DATE_NAME = /^(.*[_-])?(published|updated|created|event|start|end|due)?(at|date)$/i;
const URL_NAME = /^(website|homepage|url|.*[_-]url|githuburl|twitterurl|docsurl|docsbaseurl|docssiteurl|linkedinurl|youtubeurl)$/i;
const PAGE_SLUG = /^(home|homepage|about|aboutus|contact|contactus|pricing|services)(page)?$|page$/i;
const LINK_WORDS = /(url|link|href)$/i;
const LABEL_NAME = /^(.*?)(label|text)$/i;

/** Every group of sibling fields in a schema, with a dotted path for the message. */
function* fieldGroups(fields: AnyField[], path: string): Generator<{ path: string; fields: AnyField[] }> {
  const flat = fields.flatMap((field) => (field.type === "row" ? (field.fields ?? []) : [field]));
  yield { path, fields: flat };
  for (const field of flat) {
    if (field.fields) yield* fieldGroups(field.fields, `${path}.${field.name}`);
    for (const block of field.blocks ?? []) yield* fieldGroups(block.fields ?? [], `${path}.${field.name}.${block.slug}`);
  }
}

function checkFields(entity: Entity): DoctorFinding[] {
  const findings: DoctorFinding[] = [];
  const advise = (id: string, message: string, fix: string) => findings.push({ id, level: "advice", area: "model", message, fix });

  for (const group of fieldGroups(entity.fields ?? [], entity.slug)) {
    const links = group.fields.filter((field) => field.type === "url" || (field.type === "text" && LINK_WORDS.test(field.name ?? "")));
    for (const field of group.fields) {
      const name = field.name ?? "";
      if (field.type !== "text" && field.type !== "textarea" && field.type !== "url") continue;

      if (IMAGE_NAME.test(name) && field.type !== "textarea") {
        advise(
          "model.image-as-url",
          `${group.path}.${name} stores a picture as text, so the editor cannot upload one.`,
          "Use defineImageField with relationTo set to an upload collection.",
        );
        continue;
      }
      if ((field.type === "text" || field.type === "textarea") && COLOR_NAME.test(name)) {
        advise(
          "model.color-as-text",
          `${group.path}.${name} stores a color as plain text, so editors have no color picker.`,
          "Use defineColorField instead of defineTextField/defineTextareaField. Existing hex values keep working.",
        );
        continue;
      }
      if (field.type === "textarea") continue;
      if (field.type === "text" && ICON_NAME.test(name)) {
        advise(
          "model.icon-as-text",
          `${group.path}.${name} stores an icon name as plain text, so editors have no icon picker.`,
          "Use defineIconField instead of defineTextField. Existing PascalCase Lucide names keep working.",
        );
        continue;
      }
      if (field.type === "text" && EMAIL_NAME.test(name)) {
        advise(
          "model.email-as-text",
          `${group.path}.${name} stores an email address as plain text, skipping email validation.`,
          "Use defineEmailField instead of defineTextField.",
        );
        continue;
      }
      if (field.type === "text" && DATE_NAME.test(name) && name.toLowerCase() !== "at") {
        advise(
          "model.date-as-text",
          `${group.path}.${name} stores a date as plain text, so editors have no date picker and sorting may be wrong.`,
          "Use defineDateField (or defineDateTimeField for timestamps) instead of defineTextField.",
        );
        continue;
      }
      if (field.type === "text" && URL_NAME.test(name) && !LINK_WORDS.test(name.replace(/url$/i, ""))) {
        // Keep `separate-link-label` logic working cleanly below when a sibling label exists.
        if (URL_NAME.test(name) && name.toLowerCase() !== "previewurl") {
          advise(
            "model.url-as-text",
            `${group.path}.${name} stores a link as plain text, losing URL validation and the link picker.`,
            "Use defineUrlField instead of defineTextField (handle both string and { url, label } when rendering).",
          );
          continue;
        }
      }
      const label = field.type === "text" ? LABEL_NAME.exec(name) : null;
      if (!label) continue;
      // `ctaLabel` belongs to `ctaUrl`; a bare `label` belongs to the only link beside it. A bare `text` is usually
      // the content itself, such as a quote, so it is left alone.
      const stem = label[1]!.toLowerCase();
      if (!stem && label[2]!.toLowerCase() === "text") continue;
      const link = links.find((other) => {
        const otherName = (other.name ?? "").toLowerCase();
        return other !== field && (stem ? otherName.replace(LINK_WORDS, "") === stem.replace(LINK_WORDS, "") : links.length === 1);
      });
      if (link) {
        advise(
          "model.separate-link-label",
          `${group.path}.${name} is a separate label for ${group.path}.${link.name}.`,
          `Keep one defineUrlField: its value holds the label and the address. Remove "${name}".`,
        );
      }
    }
  }
  return findings;
}

/** Ways the content model will make editing harder. None of them breaks the app. */
export function checkModel(config: DyrectedConfig): DoctorFinding[] {
  // Plugin collections are the plugin's to model.
  const fromPlugins = new Set((config.pluginState?.plugins ?? []).flatMap((plugin) => plugin.collections));
  const collections = (config.collections ?? []).filter((c) => !fromPlugins.has(c.slug) && !c.slug.startsWith("__")) as Entity[];
  const globals = (config.globals ?? []) as Entity[];
  const blocks = (config as { blocks?: Array<{ slug: string; fields?: AnyField[] }> }).blocks ?? [];
  const findings = [...collections, ...globals, ...blocks.map((block) => ({ slug: `blocks.${block.slug}`, fields: block.fields }))].flatMap(checkFields);

  for (const global of globals) {
    const routed = PAGE_SLUG.test(global.slug.replace(/[-_]/g, "")) || (global.fields ?? []).some((f) => f.name === "slug" || f.name === "path");
    if (routed) {
      findings.push({
        id: "model.page-as-global",
        level: "advice",
        area: "model",
        message: `The global "${global.slug}" looks like a page with its own address, so editors cannot add more like it.`,
        fix: "Make it a document in a `pages` collection, found by its slug.",
      });
    }
    const admin = (global as { admin?: { previewUrl?: unknown; previewMode?: unknown } }).admin;
    if (admin?.previewMode === "token") {
      findings.push({
        id: "model.global-preview-token",
        level: "warning",
        area: "model",
        message: `The global "${global.slug}" sets admin.previewMode to "token", which globals do not support yet.`,
        fix: `Remove \`admin.previewMode\` or set it to \`"postMessage"\` on "${global.slug}".`,
      });
    }
    if (typeof admin?.previewUrl === "string" && /^https?:\/\//i.test(admin.previewUrl.trim())) {
      findings.push({
        id: "model.global-preview-absolute-url",
        level: "advice",
        area: "model",
        message: `The global "${global.slug}" uses an absolute admin.previewUrl, which breaks across local and staging environments.`,
        fix: `Use a relative path such as \`"/"\` for \`admin.previewUrl\` on "${global.slug}".`,
      });
    }
  }
  for (const [kind, entities] of [["collection", collections], ["global", globals]] as const) {
    const writes = kind === "global" ? ["update"] : ["create", "update", "delete"];
    for (const entity of entities) {
      const access = entity.access as Record<string, unknown> | undefined;
      // Auth collections have their own protections, so only a complete lack of rules is worth raising there.
      const open = access ? (entity.auth ? [] : writes.filter((operation) => access[operation] === undefined)) : writes;
      if (open.length === 0) continue;
      findings.push({
        id: "model.no-access",
        level: "advice",
        area: "model",
        message: `The ${kind} "${entity.slug}" has no access rule for ${open.join(", ")}, so anyone who can reach the API can do ${open.length === 1 ? "it" : "them"}.`,
        fix: `Set \`access.${open.join("\`, \`access.")}\` on "${entity.slug}".`,
      });
    }
  }
  return findings;
}

/** Settings behind "View site", the edit button and "Ask my developer" that would leave one of them missing. */
export function checkSite(config: DyrectedConfig, env: NodeJS.ProcessEnv = process.env): DoctorFinding[] {
  const findings: DoctorFinding[] = [];
  const admin = config.admin ?? {};
  const warn = (id: string, message: string, fix: string, level: "warning" | "advice" = "warning") =>
    findings.push({ id, level, area: "site", message, fix });

  if (!admin.siteUrl) {
    const hasPreview = [...(config.collections ?? []), ...(config.globals ?? [])].some(
      (entity) => (entity as { admin?: { previewUrl?: unknown } }).admin?.previewUrl,
    );
    if (admin.editBar?.enabled) {
      warn(
        "site.edit-bar-without-site-url",
        "`admin.editBar` is on but `admin.siteUrl` is not set, so the admin has no \"View site\" link.",
        "Set `admin.siteUrl` to your website's address.",
      );
    } else if (hasPreview) {
      warn(
        "site.preview-without-site-url",
        "Content has a preview URL but `admin.siteUrl` is not set, so the admin has no \"View site\" link.",
        "Set `admin.siteUrl` to your website's address.",
        "advice",
      );
    }
  }

  // A Cloud admin is on its own origin, so the website has to be told where it is.
  if (
    admin.editBar?.enabled &&
    isCloudProject(config, env) &&
    !env.NEXT_PUBLIC_DYRECTED_ADMIN_URL &&
    !env.NUXT_PUBLIC_DYRECTED_ADMIN_URL
  ) {
    warn(
      "site.edit-bar-without-admin-url",
      "`admin.editBar` is on, but nothing says where the hosted admin is, so the button would link to /admin on your website.",
      "Set NEXT_PUBLIC_DYRECTED_ADMIN_URL or NUXT_PUBLIC_DYRECTED_ADMIN_URL, or pass `adminUrl` to <DyrectedEditBar>.",
    );
  }

  const ask = admin.askDeveloper as { whatsapp?: string; email?: string } | undefined;
  if (ask) {
    const digits = ask.whatsapp?.replace(/[\s()-]/g, "");
    if (digits !== undefined && !/^\+[1-9]\d{6,14}$/.test(digits)) {
      warn(
        "site.ask-developer-number",
        "`admin.askDeveloper.whatsapp` is not an international number, so WhatsApp would open the wrong chat or none.",
        "Set `admin.askDeveloper.whatsapp` with the country code, such as \"+2348012345678\".",
      );
    } else if (ask.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ask.email)) {
      warn("site.ask-developer-email", "`admin.askDeveloper.email` is not an email address.", "Set `admin.askDeveloper.email` to an address you read.");
    } else if (digits === undefined && ask.email === undefined) {
      warn(
        "site.ask-developer-empty",
        "`admin.askDeveloper` has no channel, so there is no \"Ask my developer\" button.",
        "Set `admin.askDeveloper` to { whatsapp: \"+...\" } or { email: \"...\" }.",
      );
    }
  }
  return findings;
}

const ENV_FILES = [".env", ".env.local", ".env.production"];
const SECRET_LINE = /^(?:export )?(\w*DYRECTED_SECRET_KEY)=[ \t]*["']?[^\s"'#]/m;
const PUBLIC_SECRET = /^(?:export )?((?:NEXT_PUBLIC_|NUXT_PUBLIC_|VITE_)\w+)=[ \t]*["']?sk_live_/gm;

const tracked = (cwd: string, file: string) => {
  try {
    execFileSync("git", ["ls-files", "--error-unmatch", file], { cwd, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

/** A secret key committed to git, or given a name the browser can read. No value is ever reported. */
export function checkEnvFiles(cwd: string): DoctorFinding[] {
  const findings: DoctorFinding[] = [];
  for (const file of ENV_FILES) {
    const filePath = path.join(cwd, file);
    if (!fs.existsSync(filePath)) continue;
    const contents = fs.readFileSync(filePath, "utf8");
    if (SECRET_LINE.test(contents) && tracked(cwd, file)) {
      findings.push({
        id: "env.secret-committed",
        level: "warning",
        area: "secrets",
        message: `${file} is committed to git and holds DYRECTED_SECRET_KEY.`,
        fix: `Run git rm --cached ${file}, add it to .gitignore, and replace the key under Build → API Keys.`,
      });
    }
    for (const [, name] of contents.matchAll(PUBLIC_SECRET)) {
      findings.push({
        id: "env.secret-public",
        level: "warning",
        area: "secrets",
        message: `${name} in ${file} holds a secret key, and the browser can read it.`,
        fix: "Put the publishable key there instead, and replace the secret key under Build → API Keys.",
      });
    }
  }
  return findings;
}
