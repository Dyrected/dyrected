import type {
  CollectionConfig,
  DatabaseAdapter,
  Field,
  PaginatedResult,
} from "../types/index.js";
import { DefaultsService } from "./defaults.service.js";
import { stripAuthSecrets } from "../utils/auth-secrets.js";
import jexl from "jexl";

export class PopulationService {
  private db: DatabaseAdapter;
  private collections: CollectionConfig[];

  constructor(db: DatabaseAdapter, collections: CollectionConfig[]) {
    this.db = db;
    this.collections = collections;
  }

  /**
   * A related document as it may be shown to a client. Auth collections hold
   * credentials, so they are stripped here, in the one place every populated
   * document passes through, rather than trusting each caller to remember.
   */
  private forClient<T>(collection: CollectionConfig, doc: T): T {
    return collection.auth ? stripAuthSecrets(doc) : doc;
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
            const populatedDocs = await this.populate({
              data: result.docs.map((doc) =>
                DefaultsService.apply(
                  targetCollection.fields,
                  this.forClient(targetCollection, doc),
                ),
              ),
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

              const docWithDefaults = DefaultsService.apply(
                relatedCollection.fields,
                this.forClient(relatedCollection, doc),
              );
              return this.populate({
                data: docWithDefaults,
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
            const docWithDefaults = DefaultsService.apply(
                relatedCollection.fields,
                this.forClient(relatedCollection, doc),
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
          if (doc && typeof doc === "object") {
            const docWithDefaults = DefaultsService.apply(
                relatedCollection.fields,
                this.forClient(relatedCollection, doc),
              );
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
                if (previewUrlPattern.includes("{{")) {
                  resolvedUrl = previewUrlPattern.replace(
                    /{{(.*?)}}/g,
                    (_, key) => String(docWithDefaults[key.trim()] || ""),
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
                    resolvedUrl = previewUrlPattern.replace(
                      /:([a-zA-Z0-9_]+)/g,
                      (_, key) => String(docWithDefaults[key] || ""),
                    );
                  }
                } else {
                  resolvedUrl = previewUrlPattern.replace(
                    /:([a-zA-Z0-9_]+)/g,
                    (_, key) => String(docWithDefaults[key] || ""),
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
