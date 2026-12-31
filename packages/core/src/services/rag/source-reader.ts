import type { DatabaseAdapter } from '../../types/adapters.js';
import type { AuthenticatedUser, DyrectedConfig } from '../../types/index.js';
import type { AIChunk } from '../../types/ai.js';
import { CollectionService, type RequestScope } from '../collection.service.js';
import { ServiceError } from '../errors.js';
import { sanitizeDocForAI } from '../../utils/ai-pii.js';
import { resolveTenantPolicy } from '../../utils/multi-tenant.js';
import { extractTextFromDoc } from './normalizer.js';

const flatten = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * Says whether a caller may be shown an indexed snippet, and under what title. The record is read through
 * `CollectionService` as that caller, and the snippet must still be part of what they can see.
 */
export function createSourceReader(args: {
  db: DatabaseAdapter;
  config: DyrectedConfig;
  projectId: string;
  user?: AuthenticatedUser;
  tenantId?: string;
}) {
  const { db, user, projectId, tenantId } = args;
  const config = { ...args.config, db };
  const scope: RequestScope = {
    config,
    user,
    req: { query: {}, headers: {}, user, siteId: projectId } as unknown as RequestScope['req'],
    projectId,
  };
  const cache = new Map<string, Promise<{ title: string; fields: Map<string, string> } | null>>();

  const load = async (collectionSlug: string, documentId: string) => {
    const collection = config.collections.find((c) => c.slug === collectionSlug);
    if (!collection) return null;
    let doc: Record<string, unknown>;
    try {
      doc = await new CollectionService(collection).findOne({ id: documentId, depth: 0 }, scope);
    } catch (error) {
      if (error instanceof ServiceError) return null;
      throw error;
    }
    if (tenantId) {
      const policy = resolveTenantPolicy(config.admin?.multiTenant, collection.fields);
      const stored = policy ? await db.findOne({ collection: collectionSlug, id: documentId }) : null;
      if (policy && String((stored as Record<string, unknown> | null)?.[policy.tenantField]) !== String(tenantId)) return null;
    }
    const clean = sanitizeDocForAI({ doc, collectionConfig: collection, globalAIConfig: config.ai });
    const titleField = collection.ai?.rag?.titleField || collection.admin?.useAsTitle || 'title';
    return {
      title: String(
        clean[titleField] || clean.name || clean.headline || clean.question || `${collection.labels?.singular || collection.slug} #${documentId}`,
      ),
      fields: new Map(extractTextFromDoc(clean, collection.ai?.rag?.fields).map((entry) => [entry.field, flatten(entry.text)])),
    };
  };

  return async (chunk: AIChunk): Promise<{ title: string } | null> => {
    const key = `${chunk.collection}/${chunk.documentId}`;
    let pending = cache.get(key);
    if (!pending) {
      pending = load(chunk.collection, chunk.documentId);
      cache.set(key, pending);
    }
    const record = await pending;
    return record?.fields.get(chunk.field)?.includes(flatten(chunk.text)) ? { title: record.title } : null;
  };
}
