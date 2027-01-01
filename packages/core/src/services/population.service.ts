import type {
  AuthenticatedUser,
  BaseDocument,
  CollectionConfig,
  DatabaseAdapter,
  DyrectedConfig,
  Field,
  HookRequestContext,
  PaginatedResult,
  WorkflowConfig,
  WorkflowMetadata,
} from "../types/index.js";
import { applyFieldReadAccess, resolveCollectionAccess } from "../utils/access-control.js";
import { stripAuthSecrets } from "../utils/auth-secrets.js";
import { interpolateUrlPattern } from "../utils/url-pattern.js";
import { materializeWorkflowDocument } from "../workflows.js";
import { DefaultsService } from "./defaults.service.js";
import jexl from "jexl";

/**
 * Who is reading, so related records can be checked against their own
 * collection's `access.read` and field-level `access.read` rules.
 */
export interface PopulationAccess {
  config: DyrectedConfig;
  user: AuthenticatedUser | undefined;
  req: HookRequestContext;
}

/**
 * The document a link's address is built from: where the target is served, or will be once published.
 * A pending draft may hold a slug the site does not serve yet, so the published values win. Only keys
 * the reader can already see are taken, so field read access still applies.
 */
function asLinkTarget(
  stored: BaseDocument,
  visible: Record<string, unknown>,
  workflow: WorkflowConfig,
): Record<string, unknown> {
  // No user, so this is the published copy. It is `null` when nothing has been published.
  const live = materializeWorkflowDocument(stored, workflow, undefined);
  const source = live
    ? Object.fromEntries(Object.keys(visible).filter((key) => key in live).map((key) => [key, live[key]]))
    : visible;
  const meta = (stored.__workflow ?? live?._workflow ?? visible._workflow) as Partial<WorkflowMetadata> | undefined;
  return {
    ...source,
    _workflow: { ...meta, publishedRevision: meta?.publishedRevision ?? meta?.revision ?? 1 },
  };
}

export class PopulationService {
  private db: DatabaseAdapter;
  private collections: CollectionConfig[];
  private access: PopulationAccess | null;
  /**
   * Read decisions for this service's lifetime (one request), so a record that
   * appears in many rows (the same author on every post) is checked once.
   */
  private readable = new Map<string, Promise<Record<string, unknown> | null>>();

  /**
   * @param access The reader. Related records the reader cannot read are left
   *   out, and fields they cannot read are removed. Pass `null` only for
   *   trusted server-side use that has no reader, because it skips every check.
   */
  constructor(
    db: DatabaseAdapter,
    collections: CollectionConfig[],
    access: PopulationAccess | null,
  ) {
    this.db = db;
    this.collections = collections;
    this.access = access;
  }

  /**
   * Returns the related record as the reader may see it, or `null` when they
   * may not read it at all. A rule that returns a query constraint (such as
   * `{ tenantId: { equals: user.tenantId } }`) is checked against the database,
   * the same way a direct fetch by id is.
   */
  private readableDoc(
    collection: CollectionConfig,
    raw: Record<string, unknown>,
  ): Promise<Record<string, unknown> | null> {
    // Credentials (password hash, reset and invite tokens, lock state) are never part of a
    // populated document, whoever is reading and whatever the collection's field rules say.
    const doc = collection.auth ? stripAuthSecrets(raw) : raw;
    const access = this.access;
    if (!access) return Promise.resolve(doc);

    const id = typeof doc.id === "string" || typeof doc.id === "number" ? String(doc.id) : undefined;
    // A related record shows what a direct read would: not another person's unpublished draft.
    const workflow = collection.workflow;
    const key = id ? `${collection.slug}:${id}` : undefined;
    const cached = key ? this.readable.get(key) : undefined;
    if (cached) return cached;

    const pending = (async () => {
      const visible = workflow ? materializeWorkflowDocument(doc as BaseDocument, workflow, access.user) : doc;
      if (!visible) return null;
      const decision = await resolveCollectionAccess(
        access.config,
        collection.slug,
        "read",
        collection.access?.read,
        { user: access.user, req: access.req, doc: visible, id },
      );
      // A constraint cannot be checked without an id to match it against.
      if (!decision.allowed || (decision.constraint && !id)) return null;
      return applyFieldReadAccess(
        {
          config: access.config,
          fields: collection.fields,
          user: access.user,
          req: access.req,
          doc: visible,
        },
        visible,
      );
    })();

    if (key) this.readable.set(key, pending);
    return pending;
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
            const where = { [field.on]: { equals: docId } };
            const joinLimit = field.limit ?? 10;
            const result = await this.db.find({
              collection: field.collection,
              where,
              limit: joinLimit,
            });

            // Join population consumes one depth level, matching relationship fields.
            // Drop joined records the reader cannot read, and take them out of
            // the total so the count does not reveal them. Hidden records on
            // later pages cannot be told apart without reading them, so on a
            // paged join the total can still include some.
            const readableDocs = (
              await Promise.all(
                result.docs.map((doc) => this.readableDoc(targetCollection, doc)),
              )
            ).filter((doc): doc is Record<string, unknown> => doc !== null);
            const hiddenCount = result.docs.length - readableDocs.length;

            const populatedDocs = await this.populate({
              data: readableDocs.map((doc) =>
                DefaultsService.apply(targetCollection.fields, doc),
              ),
              fields: targetCollection.fields,
              currentDepth: currentDepth + 1,
              maxDepth,
            });

            populatedDoc[field.name!] = {
              docs: populatedDocs,
              hasNextPage: result.page * result.limit < result.total,
              totalDocs: Math.max(result.total - hiddenCount, populatedDocs.length),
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
          const items = await Promise.all(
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

              // A record the reader cannot read stays as its stored ID, so the list keeps its
              // length and order and nothing else about the record is revealed.
              const readable = await this.readableDoc(relatedCollection, doc);
              if (!readable) return typeof id === "string" ? id : (doc as { id?: unknown }).id ?? id;

              const docWithDefaults = DefaultsService.apply(
                relatedCollection.fields,
                readable,
              );
              return this.populate({
                data: docWithDefaults,
                fields: relatedCollection.fields,
                currentDepth: currentDepth + 1,
                maxDepth,
              });
            }),
          );
          populatedDoc[field.name] = items;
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
            const readable = await this.readableDoc(relatedCollection, doc);
            if (!readable) {
              // The reader may not read it: keep the stored ID and reveal nothing else.
              populatedDoc[field.name] =
                typeof value === "string" ? value : (doc as { id?: unknown }).id ?? value;
            } else {
              const docWithDefaults = DefaultsService.apply(
                relatedCollection.fields,
                readable,
              );
              populatedDoc[field.name] = await this.populate({
                data: docWithDefaults,
                fields: relatedCollection.fields,
                currentDepth: currentDepth + 1,
                maxDepth,
              });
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
          const readable =
            doc && typeof doc === "object"
              ? await this.readableDoc(relatedCollection, doc)
              : null;
          if (readable) {
            const docWithDefaults = DefaultsService.apply(
              relatedCollection.fields,
              readable,
            );
            const populatedDocValue = await this.populate({
              data: docWithDefaults,
              fields: relatedCollection.fields,
              currentDepth: currentDepth + 1,
              maxDepth,
            });
            const linkDoc = relatedCollection.workflow
              ? asLinkTarget(doc as BaseDocument, docWithDefaults, relatedCollection.workflow)
              : docWithDefaults;

            const identifier = linkDoc.slug || linkDoc.id;
            let resolvedUrl = `/collections/${value.relationTo}/${identifier}`;

            const previewUrlPattern =
              relatedCollection.admin?.previewUrl ||
              relatedCollection.admin?.urlPattern;
            if (previewUrlPattern) {
              if (typeof previewUrlPattern === "function") {
                try {
                  resolvedUrl =
                    previewUrlPattern(linkDoc, { locale: "en" }) ||
                    resolvedUrl;
                } catch {}
              } else if (typeof previewUrlPattern === "string") {
                if (previewUrlPattern.includes("{")) {
                  // `{field}` and `{{field}}` placeholders
                  resolvedUrl = interpolateUrlPattern(
                    previewUrlPattern,
                    linkDoc,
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
                      linkDoc,
                    );
                  } catch (_err) {
                    resolvedUrl = interpolateUrlPattern(
                      previewUrlPattern,
                      linkDoc,
                    );
                  }
                } else {
                  // `:field` placeholders, or a fixed path
                  resolvedUrl = interpolateUrlPattern(
                    previewUrlPattern,
                    linkDoc,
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
