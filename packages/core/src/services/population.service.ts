import type {
  AuthenticatedUser,
  CollectionConfig,
  DatabaseAdapter,
  DyrectedConfig,
  Field,
  HookRequestContext,
  PaginatedResult,
} from "../types/index.js";
import {
  applyFieldReadAccess,
  mergeWhereConstraint,
  resolveCollectionAccess,
} from "../utils/access-control.js";
import { DefaultsService } from "./defaults.service.js";
import { stripAuthSecrets } from "../utils/auth-secrets.js";
import { interpolateUrlPattern } from "../utils/url-pattern.js";
import jexl from "jexl";

const UPGRADE_GUIDE_URL =
  "https://dyrected.com/docs/troubleshooting/upgrading-from-2-26";

/** Collections already reported, so each is mentioned once per process. */
const reportedWithheld = new Set<string>();

/** Test hook: forget which collections were already reported. */
export function resetWithheldRelatedWarnings(): void {
  reportedWithheld.clear();
}

/**
 * Says, once per collection, that related documents are being returned as IDs
 * because that collection's `access.read` denied the request. This is correct
 * for a private collection, but after an upgrade it is also the reason a page
 * that used to show an author or image suddenly shows nothing, and nothing else
 * would tell the site owner why.
 */
function reportWithheldRelated(collection: CollectionConfig): void {
  if (reportedWithheld.has(collection.slug)) return;
  reportedWithheld.add(collection.slug);
  console.warn(
    `[dyrected] Related "${collection.slug}" documents are returned as IDs because ` +
      `${collection.slug}.access.read does not allow this request. That is expected ` +
      `if the collection is private. If a page that used to show them is now empty, ` +
      `adjust that rule or fetch them separately. ${UPGRADE_GUIDE_URL}`,
  );
}

/**
 * Who is reading. When given, every related document is checked against its own
 * collection's `access.read` and field-level read rules before it is shown.
 * Leave it out only for trusted, server-side callers (indexing, exports).
 */
export interface PopulationViewer {
  config: DyrectedConfig;
  user: AuthenticatedUser | undefined;
  req: HookRequestContext;
}

export class PopulationService {
  private db: DatabaseAdapter;
  private collections: CollectionConfig[];
  private viewer?: PopulationViewer;
  /** Read decisions for this request, so one author on ten posts is checked once. */
  private readDecisions = new Map<string, Promise<boolean>>();

  constructor(
    db: DatabaseAdapter,
    collections: CollectionConfig[],
    viewer?: PopulationViewer,
  ) {
    this.db = db;
    this.collections = collections;
    this.viewer = viewer;
  }

  /** May the current viewer read this related document? Trusted callers always may. */
  private canRead(
    collection: CollectionConfig,
    doc: Record<string, unknown>,
  ): Promise<boolean> {
    const viewer = this.viewer;
    if (!viewer) return Promise.resolve(true);

    const id = typeof doc.id === "string" ? doc.id : undefined;
    const key = id ? `${collection.slug}:${id}` : undefined;
    const cached = key ? this.readDecisions.get(key) : undefined;
    if (cached) return cached;

    const decision = resolveCollectionAccess(
      viewer.config,
      collection.slug,
      "read",
      collection.access?.read,
      { id, user: viewer.user, req: viewer.req, doc },
    ).then((result) => result.allowed);
    if (key) this.readDecisions.set(key, decision);
    return decision;
  }

  /**
   * The list-level read rule of a collection for this viewer, evaluated the way
   * the collection's own list route does: either denied outright, or allowed
   * with an optional row filter to add to the query. Trusted callers (no
   * viewer) always get everything.
   */
  private async readScope(
    collection: CollectionConfig,
  ): Promise<{ allowed: boolean; constraint?: Record<string, unknown> }> {
    const viewer = this.viewer;
    if (!viewer) return { allowed: true };
    return resolveCollectionAccess(
      viewer.config,
      collection.slug,
      "read",
      collection.access?.read,
      { user: viewer.user, req: viewer.req },
    );
  }

  /**
   * A related document as it may be shown to this viewer, or `null` when they
   * may not read it (the caller then keeps the bare ID). This is the one place
   * every populated document passes through, so it also strips credentials of
   * auth collections and applies field-level read rules, rather than trusting
   * each call site to remember.
   *
   * Defaults are applied before field rules so a hidden field's `defaultValue`
   * cannot reappear.
   */
  private async visibleRelated(
    collection: CollectionConfig,
    raw: Record<string, unknown>,
    options: { readChecked?: boolean } = {},
  ): Promise<Record<string, unknown> | null> {
    if (!options.readChecked && !(await this.canRead(collection, raw))) {
      reportWithheldRelated(collection);
      return null;
    }

    const safe = collection.auth ? stripAuthSecrets(raw) : raw;
    const withDefaults = DefaultsService.apply(collection.fields, safe);
    const viewer = this.viewer;
    if (!viewer) return withDefaults;

    return applyFieldReadAccess(
      {
        config: viewer.config,
        fields: collection.fields,
        user: viewer.user,
        req: viewer.req,
        doc: withDefaults,
      },
      withDefaults,
    );
  }

  /**
   * Recursively populate relationship fields in a document or array of documents.
   */
  async populate(args: {
    data: any;
    fields: Field[];
    currentDepth?: number;
    maxDepth?: number;
  }): Promise<any> {
    const { data, fields, currentDepth = 0, maxDepth = 10 } = args;

    if (currentDepth >= maxDepth || !data) {
      return data;
    }

    if (Array.isArray(data)) {
      return Promise.all(
        data.map((item) => this.populate({ ...args, data: item })),
      );
    }

    const populatedDoc = { ...data };

    for (const field of fields) {
      // Handle Join Fields within the remaining depth budget.
      if (
        (field.type as string) === "join" &&
        field.collection &&
        field.on &&
        currentDepth < maxDepth
      ) {
        const targetCollection = this.collections.find(
          (c) => c.slug === field.collection,
        );
        if (targetCollection) {
          const docId = populatedDoc.id;
          if (docId) {
            // The join lists the target's documents, so it follows the target's
            // list rule: refused outright, or narrowed by its row filter. The
            // filter goes into the query so totals and paging stay accurate.
            const scope = await this.readScope(targetCollection);
            if (!scope.allowed) {
              reportWithheldRelated(targetCollection);
              populatedDoc[field.name!] = {
                docs: [],
                hasNextPage: false,
                totalDocs: 0,
              };
              continue;
            }
            const baseWhere = { [field.on]: { equals: docId } };
            const where = scope.constraint
              ? mergeWhereConstraint(baseWhere, scope.constraint)
              : baseWhere;
            const joinLimit = field.limit ?? 10;
            const result = await this.db.find({
              collection: field.collection,
              where,
              limit: joinLimit,
            });

            // Row access is settled by the query; field rules still apply.
            const visibleDocs = (
              await Promise.all(
                result.docs.map((doc) =>
                  this.visibleRelated(targetCollection, doc, {
                    readChecked: true,
                  }),
                ),
              )
            ).filter((doc): doc is Record<string, unknown> => doc !== null);

            // Join population consumes one depth level, matching relationship fields.
            const populatedDocs = await this.populate({
              data: visibleDocs,
              fields: targetCollection.fields,
              currentDepth: currentDepth + 1,
              maxDepth,
            });

            populatedDoc[field.name!] = {
              docs: populatedDocs,
              hasNextPage: result.page * result.limit < result.total,
              totalDocs: result.total,
            };
          }
        }
        continue;
      }

      if ((field.type as string) === "row" && field.fields) {
        const rowPopulated = await this.populate({
          data,
          fields: field.fields,
          currentDepth,
          maxDepth,
        });
        Object.assign(populatedDoc, rowPopulated);
        continue;
      }
      if (!field.name) continue;
      const value = populatedDoc[field.name];

      // Handle Relationship & Upload Fields
      const fieldType = field.type as string;
      const isRelationship = fieldType === "relationship";
      const isUpload = fieldType === "upload" || fieldType === "image" || fieldType === "media";
      const targetRelationTo =
        field.relationTo ||
        (isUpload ? this.collections.find((c) => c.upload)?.slug || "media" : undefined);

      if ((isRelationship || isUpload) && targetRelationTo && value) {
        const relatedCollection = this.collections.find(
          (c) => c.slug === targetRelationTo,
        );
        if (!relatedCollection) continue;

        if (Array.isArray(value)) {
          // Multi-relationship / Multi-upload
          populatedDoc[field.name] = await Promise.all(
            value.map(async (id: any) => {
              if (!id) return id;

              let doc = id;
              if (typeof id === "string") {
                doc = await this.db.findOne({
                  collection: targetRelationTo!,
                  id,
                });
              }

              if (!doc || typeof doc !== "object") return id;

              const visible = await this.visibleRelated(relatedCollection, doc);
              // Not readable by this viewer: keep the reference, show nothing.
              if (!visible) return typeof id === "string" ? id : doc.id;
              return this.populate({
                data: visible,
                fields: relatedCollection.fields,
                currentDepth: currentDepth + 1,
                maxDepth,
              });
            }),
          );
        } else if (value) {
          // Single relationship / Single upload
          let doc = value;
          if (typeof value === "string") {
            doc = await this.db.findOne({
              collection: targetRelationTo,
              id: value,
            });
          }

          if (doc && typeof doc === "object") {
            const visible = await this.visibleRelated(relatedCollection, doc);
            // Not readable by this viewer: the field keeps its bare ID.
            if (visible) {
              populatedDoc[field.name] = await this.populate({
                data: visible,
                fields: relatedCollection.fields,
                currentDepth: currentDepth + 1,
                maxDepth,
              });
            } else if (typeof doc.id === "string") {
              populatedDoc[field.name] = doc.id;
            }
          }
        }
      }

      // Handle URL Fields with internal relationships
      if (
        field.type === "url" &&
        value &&
        typeof value === "object" &&
        value.type === "internal" &&
        value.relationTo &&
        value.value
      ) {
        const relatedCollection = this.collections.find(
          (c) => c.slug === value.relationTo,
        );
        if (relatedCollection) {
          const doc = await this.db.findOne({
            collection: value.relationTo,
            id: value.value,
          });
          // An internal link to a document this viewer may not read stays an
          // unresolved reference (no `url`, no `doc`).
          const docWithDefaults =
            doc && typeof doc === "object"
              ? await this.visibleRelated(relatedCollection, doc)
              : null;
          if (docWithDefaults) {
            const populatedDocValue = await this.populate({
              data: docWithDefaults,
              fields: relatedCollection.fields,
              currentDepth: currentDepth + 1,
              maxDepth,
            });
            const identifier = docWithDefaults.slug || docWithDefaults.id;
            let resolvedUrl = `/collections/${value.relationTo}/${identifier}`;

            const previewUrlPattern =
              relatedCollection.admin?.previewUrl ||
              relatedCollection.admin?.urlPattern;
            if (previewUrlPattern) {
              if (typeof previewUrlPattern === "function") {
                try {
                  resolvedUrl =
                    previewUrlPattern(docWithDefaults, { locale: "en" }) ||
                    resolvedUrl;
                } catch {}
              } else if (typeof previewUrlPattern === "string") {
                if (previewUrlPattern.includes("{")) {
                  // `{field}` and `{{field}}` placeholders
                  resolvedUrl = interpolateUrlPattern(
                    previewUrlPattern,
                    docWithDefaults,
                  );
                } else if (
                  previewUrlPattern.includes("+") ||
                  previewUrlPattern.includes("?") ||
                  previewUrlPattern.includes("==") ||
                  previewUrlPattern.includes("siteUrl")
                ) {
                  try {
                    resolvedUrl = jexl.evalSync(
                      previewUrlPattern,
                      docWithDefaults,
                    );
                  } catch (_err) {
                    resolvedUrl = interpolateUrlPattern(
                      previewUrlPattern,
                      docWithDefaults,
                    );
                  }
                } else {
                  // `:field` placeholders, or a fixed path
                  resolvedUrl = interpolateUrlPattern(
                    previewUrlPattern,
                    docWithDefaults,
                  );
                }
              }
            }

            populatedDoc[field.name] = {
              ...value,
              url: resolvedUrl,
              doc: populatedDocValue,
            };
          }
        }
      }

      // Handle Nested Fields (Arrays/Objects)
      if (
        (field.type === "array" || field.type === "object") &&
        field.fields &&
        value
      ) {
        populatedDoc[field.name] = await this.populate({
          data: value,
          fields: field.fields,
          currentDepth, // Nested fields don't consume depth, only relationships do
          maxDepth,
        });
      }

      // Handle Blocks
      if (field.type === "blocks" && field.blocks && Array.isArray(value)) {
        populatedDoc[field.name] = await Promise.all(
          value.map(async (blockData: any) => {
            const blockConfig = field.blocks!.find(
              (b) => b.slug === blockData.blockType,
            );
            if (!blockConfig) return blockData;
            return this.populate({
              data: blockData,
              fields: blockConfig.fields,
              currentDepth,
              maxDepth,
            });
          }),
        );
      }
    }

    return populatedDoc;
  }

  /**
   * Helper to populate a PaginatedResult
   */
  async populateResult(
    result: PaginatedResult,
    fields: Field[],
    maxDepth: number,
  ): Promise<PaginatedResult> {
    if (maxDepth <= 0) return result;

    const populatedDocs = await this.populate({
      data: result.docs,
      fields,
      currentDepth: 0,
      maxDepth,
    });

    return {
      ...result,
      docs: populatedDocs,
    };
  }
}
