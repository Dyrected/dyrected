import type { CollectionConfig, Field, GlobalConfig, RichTextFeature } from "../types/index.js";
import { mergeDynamicConfig } from "../utils/block-references.js";
import { collectPlaceholderGlobals, interpolateTemplate, type PlaceholderContext } from "../utils/placeholders.js";
import { sanitizeRichText } from "../utils/rich-text-sanitizer.js";
import { resolveProjectId } from "../utils/tenant.js";
import type { RequestScope } from "./collection.service.js";

/**
 * The request's scope with what interpolation needs over HTTP: the project being
 * read, and the globals that project synced (`onSchemaFetch`).
 */
export async function withInterpolationScope(scope: RequestScope, projectId: string): Promise<RequestScope> {
  const { config } = scope;
  return {
    ...scope,
    projectId,
    interpolationConfig: config.onSchemaFetch
      ? mergeDynamicConfig(config, await config.onSchemaFetch(projectId))
      : config,
  };
}

/** Reads one global as the current reader would see it through `GET /api/globals/:slug`. */
export type ReadGlobal = (global: GlobalConfig, scope: RequestScope) => Promise<unknown>;

type Visit = <T>(value: T, html: boolean, field?: Field) => T;

/**
 * Resolves global placeholders in documents that are about to be returned.
 *
 * Only text a person writes is touched: `text`, `textarea`, `richText` and
 * `json` fields, wherever they are nested (arrays, objects, blocks and
 * populated relationships). Ids, emails, URLs and credentials are never
 * rewritten.
 */
export class InterpolationService {
  private readonly scope: RequestScope;

  constructor(
    scope: RequestScope,
    private readonly readGlobal: ReadGlobal,
  ) {
    this.scope = scope.interpolationConfig ? { ...scope, config: scope.interpolationConfig } : scope;
  }

  /**
   * @param docs Documents already filtered to what the reader may see.
   * @param fields The fields of the collection or global they belong to.
   * @param owner The project that collection or global belongs to, if any.
   */
  async interpolate<T>(docs: T[], fields: Field[], owner?: string): Promise<T[]> {
    const referenced = new Set<string>();
    for (const doc of docs) {
      this.walk(doc, fields, (value) => {
        for (const slug of collectPlaceholderGlobals(value)) referenced.add(slug);
        return value;
      });
    }
    if (referenced.size === 0) {
      // Escaped braces still have to be written out.
      return this.apply(docs, fields, { globals: {} });
    }
    return this.apply(docs, fields, await this.load(referenced, owner));
  }

  private apply<T>(docs: T[], fields: Field[], context: PlaceholderContext): T[] {
    return docs.map((doc) =>
      this.walk(doc, fields, (value, html, field) => {
        const result = interpolateTemplate(value, context, { escapeHtml: html });
        // A value placed in a link must pass the same check the stored HTML did on save.
        return html && result !== value
          ? (sanitizeRichText(result as string, (field as { features?: RichTextFeature[] } | undefined)?.features) as typeof value)
          : result;
      }),
    );
  }

  /**
   * Loads each referenced global once, plus those their values refer to. A
   * global the reader may not read is present but empty, so its placeholders
   * render as their fallback.
   */
  private async load(referenced: Set<string>, owner?: string): Promise<PlaceholderContext> {
    const globals = new Map<string, unknown>();
    let pending = referenced;

    while (pending.size > 0) {
      const found = this.scope.config.globals.filter(
        (global) => pending.has(global.slug) && !globals.has(global.slug) && this.isVisible(global, owner),
      );
      const values = await Promise.all(found.map((global) => this.read(global)));
      found.forEach((global, index) => globals.set(global.slug, values[index]));
      pending = collectPlaceholderGlobals(values);
      for (const slug of globals.keys()) pending.delete(slug);
      if (found.length === 0) break;
    }

    return { globals: Object.fromEntries(globals) };
  }

  private isVisible(global: GlobalConfig, owner?: string): boolean {
    const project = resolveProjectId(global);
    return !project || Boolean(global.shared) || project === owner || project === this.scope.projectId;
  }

  private async read(global: GlobalConfig): Promise<unknown> {
    try {
      return (await this.readGlobal(global, this.scope)) ?? {};
    } catch (error) {
      // A refusal from the access rule or from a `beforeRead` hook hides this global, not the whole document.
      const { statusCode, status } = (error ?? {}) as { statusCode?: number; status?: number };
      if ([401, 403].includes(statusCode ?? status ?? 0)) return {};
      throw error;
    }
  }

  private walk<T>(doc: T, fields: Field[], visit: Visit): T {
    if (Array.isArray(doc)) return doc.map((item) => this.walk(item, fields, visit)) as T;
    if (doc === null || typeof doc !== "object") return doc;

    const result = { ...(doc as Record<string, unknown>) };
    for (const field of fields) {
      // Layout fields such as `row` keep their children on the same object.
      if (!field.name) {
        if (field.fields) Object.assign(result, this.walk(result, field.fields, visit));
        continue;
      }
      const value = result[field.name];
      if (value === undefined || value === null) continue;
      result[field.name] = this.walkField(value, field, visit);
    }
    return result as T;
  }

  private walkField(value: unknown, field: Field, visit: Visit): unknown {
    // `upload` and `media` are accepted as aliases of `image`, as population does.
    switch (field.type as string) {
      case "text":
      case "textarea":
      case "json":
        return visit(value, false, field);
      case "richText":
        return visit(value, typeof value === "string", field);
      case "array":
      case "object":
        return field.fields ? this.walk(value, field.fields, visit) : visit(value, false, field);
      case "blocks":
        if (!Array.isArray(value)) return value;
        return value.map((block) => {
          const config = field.blocks?.find((entry) => entry.slug === block?.blockType);
          return config ? this.walk(block, config.fields, visit) : block;
        });
      case "relationship":
      case "image":
      case "upload":
      case "media": {
        const uploads = field.type === "relationship" ? undefined : this.uploadSlug();
        const target = this.collection(field.relationTo ?? uploads);
        // Ids that were not populated are not objects, and `walk` leaves them alone.
        return target ? this.walk(value, target.fields, visit) : value;
      }
      case "join": {
        const target = this.collection(field.collection);
        const joined = value as { docs?: unknown };
        return target && joined.docs ? { ...joined, docs: this.walk(joined.docs, target.fields, visit) } : value;
      }
      case "url": {
        const link = value as { relationTo?: string; doc?: unknown };
        const target = this.collection(link.relationTo);
        return target && link.doc ? { ...link, doc: this.walk(link.doc, target.fields, visit) } : value;
      }
      default:
        return value;
    }
  }

  private collection(slug: string | undefined): CollectionConfig | undefined {
    return slug ? this.scope.config.collections.find((entry) => entry.slug === slug) : undefined;
  }

  private uploadSlug(): string {
    return this.scope.config.collections.find((entry) => entry.upload)?.slug || "media";
  }
}
