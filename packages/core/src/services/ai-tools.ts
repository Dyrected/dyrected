import { tool } from 'ai';
import { z } from 'zod';
import type { DatabaseAdapter, DyrectedConfig, AuthenticatedUser } from '../types/index.js';
import type { AIToolContext, AIAction } from '../types/ai.js';
import * as agent from './agent-tools.js';
import { DefaultsService } from './defaults.service.js';

export { validatePayloadAgainstFields } from './field-sanity.js';
import { validatePayloadAgainstFields } from './field-sanity.js';

function withTimeout<T>(promise: Promise<T>, timeoutMs = 10000, toolName = 'tool'): Promise<T> {
  let timer: any;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Tool "${toolName}" timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export function createDyrectedAITools({
  db,
  config,
  user,
  projectId,
  selectedTenant,
}: {
  db: DatabaseAdapter;
  config: DyrectedConfig;
  user?: AuthenticatedUser;
  projectId: string;
  /** The tenant chosen in the admin (`X-Tenant-Id`). */
  selectedTenant?: string;
}): Record<string, any> {
  const context: AIToolContext = { db, user, projectId, config };
  const ctx: agent.AgentContext = { config: { ...config, db }, user, projectId, selectedTenant };

  /** Runs a tool with a time limit, answering a refusal as data the model can act on. */
  const run = <T>(name: string, work: () => Promise<T>) =>
    withTimeout(
      work().catch((error) => agent.toToolError(error)),
      10000,
      name,
    );

  /** Refuses data that is missing required fields or has the wrong basic types. */
  const assertSane = (fields: any[] | undefined, data: Record<string, unknown>, partial: boolean, suggestion: string) => {
    const result = validatePayloadAgainstFields(
      (fields || []).map((f: any) => ({ name: f.name, type: f.type, required: !!f.required })),
      data,
      partial,
    );
    if (!result.valid) {
      throw new agent.AgentError(`Schema validation failed: ${result.error}`, 'VALIDATION_FAILED', { suggestion });
    }
  };

  /** Stores a proposal and answers with what the caller may see of it. */
  const propose = async (change: agent.AgentChange, summary: string, extra: Record<string, unknown> = {}) => {
    const action: AIAction = await agent.proposeChange(ctx, change, { summary, meta: { source: 'admin-chat' } });
    const visible = await agent.presentAction(ctx, action, 'model');
    return {
      actionId: action.id,
      type: action.type,
      ...(change.collection ? { collection: change.collection } : { global: change.global }),
      ...(action.documentId ? { documentId: action.documentId } : {}),
      summary,
      ...(change.type === 'createDocument' || change.type === 'restoreDocument'
        ? {}
        : { beforeSnapshot: visible?.beforeSnapshot ?? null }),
      ...(change.type === 'restoreDocument' ? {} : { proposedData: visible?.proposedData ?? {} }),
      ...extra,
      status: 'pending',
      requiresApproval: true,
    };
  };

  const builtInTools = {
    listCollections: tool({
      description: 'List all content collections available in this Dyrected CMS project',
      inputSchema: z.object({}),
      execute: async () => run('listCollections', async () => ({ collections: agent.listCollections(ctx) })),
    }),

    getCollectionSchema: tool({
      description: 'Get detailed field definitions, relations, and validation rules for a specific collection',
      inputSchema: z.object({
        collection: z.string().describe('Slug of the collection to inspect'),
      }),
      execute: async ({ collection }: { collection: string }) =>
        run('getCollectionSchema', async () => {
          const col = agent.findCollection(ctx, collection);
          return {
            slug: col.slug,
            label: col.labels?.singular || col.labels?.plural || col.slug,
            auth: !!col.auth,
            fields:
              col.fields?.map((f: any) => ({
                name: f.name,
                type: f.type,
                label: f.label,
                required: !!f.required,
                unique: !!f.unique,
                relationTo: f.relationTo,
                options: f.options,
              })) || [],
          };
        }),
    }),

    listGlobals: tool({
      description: 'List all singleton global configurations (e.g. site-settings, navigation, homepage) in this project',
      inputSchema: z.object({}),
      execute: async () => run('listGlobals', async () => ({ globals: agent.listGlobals(ctx) })),
    }),

    getGlobalSchema: tool({
      description: 'Get schema and current saved values for a singleton global configuration',
      inputSchema: z.object({
        global: z.string().describe('Slug of the global configuration (e.g. "homepage", "site-settings")'),
      }),
      execute: async ({ global: slug }: { global: string }) =>
        run('getGlobalSchema', () => agent.readGlobal(ctx, slug)),
    }),

    queryCollection: tool({
      description:
        'Query structured records from a collection using exact field filters, sorting, and pagination. Use this tool for finding documents with specific statuses, categories, date ranges, or numeric thresholds (e.g. price > 50000, status == "published"). Do NOT use this tool for open-ended conceptual or semantic questions.',
      inputSchema: z.object({
        collection: z.string().describe('Slug of the collection to query (e.g. "articles", "products", "services")'),
        where: z
          .record(z.string(), z.any())
          .optional()
          .describe('Filter criteria object (e.g. { "status": "published", "price": { "greater_than": 50000 } })'),
        sort: z.string().optional().describe('Field to sort by (prefix with "-" for descending, e.g. "-createdAt")'),
        limit: z.number().min(1).max(50).optional().default(10).describe('Maximum documents to return (1-50)'),
        page: z.number().min(1).optional().default(1).describe('Page number for pagination'),
      }),
      execute: async (args: agent.QueryArgs) =>
        run('queryCollection', () => agent.queryDocuments(ctx, args)),
    }),

    getDocument: tool({
      description: 'Retrieve a single full document by its ID from a collection',
      inputSchema: z.object({
        collection: z.string().describe('Slug of the collection'),
        id: z.string().describe('Primary key ID of the document'),
      }),
      execute: async (args: { collection: string; id: string }) =>
        run('getDocument', () => agent.getDocument(ctx, args)),
    }),

    aggregateCollection: tool({
      description:
        'Compute mathematical aggregates and summary statistics over a collection (e.g. count, sum, average, min, max, groupBy). Use this tool whenever the user asks "how many...", "what is the total...", "average price of...", or asks for counts grouped by status/category. Do NOT use semantic search for counting.',
      inputSchema: z.object({
        collection: z.string().describe('Slug of the collection to aggregate'),
        aggregates: z
          .record(
            z.string(),
            z.object({
              count: z.literal('*').optional(),
              countDistinct: z.string().optional(),
              distinct: z.string().optional(),
              sum: z.string().optional(),
              avg: z.string().optional(),
              min: z.string().optional(),
              max: z.string().optional(),
              cast: z.enum(['number', 'integer', 'float', 'string', 'boolean', 'date']).optional(),
              where: z.record(z.string(), z.any()).optional(),
            })
          )
          .describe('Named aggregate operations to calculate (e.g. { "totalCount": { "count": "*" } })'),
        groupBy: z.string().optional().describe('Optional field name to group results by (e.g. "status", "category")'),
      }),
      execute: async (args: { collection: string; aggregates: Record<string, any>; groupBy?: string }) =>
        run('aggregateCollection', () => agent.aggregateDocuments(ctx, args)),
    }),

    searchContent: tool({
      description:
        'Perform semantic vector search across unstructured text, articles, documentation, FAQs, guides, policies, and rich-text fields. Use this tool for open-ended questions, concepts, thematic topics, explanations, and qualitative inquiries (e.g. "what is our policy on refunds?", "how do we handle chargebacks?"). Do NOT use this tool for exact counts or strict numeric filtering.',
      inputSchema: z.object({
        query: z.string().describe('The natural language semantic search query or topic to look up'),
        collections: z
          .array(z.string())
          .optional()
          .describe('Optional collection slugs to restrict search scope to (e.g. ["articles", "faqs"])'),
        limit: z
          .number()
          .min(1)
          .max(10)
          .optional()
          .default(4)
          .describe('Number of top relevant snippets to return (1-10)'),
        minScore: z
          .number()
          .min(0)
          .max(1)
          .optional()
          .default(0.45)
          .describe('Minimum cosine similarity cutoff threshold (0.0 to 1.0)'),
      }),
      execute: async (args: { query: string; collections?: string[]; limit?: number; minScore?: number }) =>
        run('searchContent', () => agent.searchContent(ctx, args)),
    }),

    // Day 5: Human-in-the-Loop Mutation Proposal Tools
    proposeCreateDocument: tool({
      description:
        'Propose creating a new document in a collection. Does NOT write to the database immediately; creates a proposal requiring human approval in the chat UI.',
      inputSchema: z.object({
        collection: z.string().describe('Slug of the target collection'),
        data: z.record(z.string(), z.any()).describe('Key-value object containing the document fields to create'),
        summary: z.string().describe('Clear 1-sentence summary of the new document being created'),
      }),
      execute: async ({ collection, data, summary }: { collection: string; data: Record<string, any>; summary: string }) =>
        run('proposeCreateDocument', async () => {
          const col = agent.findCollection(ctx, collection);
          const authorized = await agent.authorizeChange(ctx, { type: 'createDocument', collection, data });
          assertSane(col.fields, DefaultsService.apply(col.fields, authorized.data), false, `Check collection schema with getCollectionSchema("${collection}").`);
          return propose({ type: 'createDocument', collection, data }, summary);
        }),
    }),

    proposeUpdateDocument: tool({
      description:
        'Propose updating specific fields on an existing document in a collection. Does NOT modify the database immediately; creates a proposal requiring human approval in the chat UI.',
      inputSchema: z.object({
        collection: z.string().describe('Slug of the target collection'),
        id: z.string().describe('Primary key ID of the document to update'),
        data: z.record(z.string(), z.any()).describe('Key-value object containing the fields to update'),
        summary: z.string().describe('Clear 1-sentence summary of the changes being proposed'),
      }),
      execute: async ({ collection, id, data, summary }: { collection: string; id: string; data: Record<string, any>; summary: string }) =>
        run('proposeUpdateDocument', async () => {
          const col = agent.findCollection(ctx, collection);
          assertSane(col.fields, data, true, `Check collection schema with getCollectionSchema("${collection}").`);
          return propose({ type: 'updateDocument', collection, documentId: id, data }, summary);
        }),
    }),

    proposeDeleteDocument: tool({
      description:
        'Propose moving an existing document from a collection to trash (soft deletion). Does NOT delete from the database immediately; creates a proposal requiring human approval in the chat UI. Agents cannot permanently delete records.',
      inputSchema: z.object({
        collection: z.string().describe('Slug of the target collection'),
        id: z.string().describe('Primary key ID of the document to delete'),
        summary: z.string().describe('Clear explanation of why this document should be moved to trash'),
      }),
      execute: async ({ collection, id, summary }: { collection: string; id: string; summary: string }) =>
        run('proposeDeleteDocument', () => propose({ type: 'deleteDocument', collection, documentId: id }, summary)),
    }),

    proposeRestoreDocument: tool({
      description:
        'Propose restoring a soft-deleted document from trash back into its collection. Does NOT restore immediately; creates a proposal requiring human approval in the chat UI.',
      inputSchema: z.object({
        collection: z.string().describe('Slug of the target collection'),
        trashId: z.string().describe('Primary key ID of the trash record to restore (or original doc ID)'),
        summary: z.string().describe('Clear explanation of why this document should be restored'),
        overrides: z.record(z.string(), z.any()).optional().describe('Optional field overrides to resolve unique or schema conflicts during restore'),
      }),
      execute: async ({ collection, trashId, summary, overrides }: { collection: string; trashId: string; summary: string; overrides?: Record<string, unknown> }) =>
        run('proposeRestoreDocument', async () => {
          const result = await propose(
            { type: 'restoreDocument', collection, documentId: trashId, data: overrides },
            summary,
            { overrides },
          );
          return { ...result, trashId: (result as { documentId?: string }).documentId };
        }),
    }),

    proposeUpdateGlobal: tool({
      description:
        'Propose modifying singleton global settings (e.g. site-settings, navigation, homepage). Does NOT modify the database immediately; creates a proposal requiring human approval in the chat UI.',
      inputSchema: z.object({
        global: z.string().describe('Slug of the global configuration (e.g. "homepage", "site-settings")'),
        data: z.record(z.string(), z.any()).describe('Key-value object containing the fields to update'),
        summary: z.string().describe('Clear 1-sentence summary of why these global settings are being updated'),
      }),
      execute: async ({ global: slug, data, summary }: { global: string; data: Record<string, any>; summary: string }) =>
        run('proposeUpdateGlobal', async () => {
          const g = agent.findGlobal(ctx, slug);
          assertSane(g.fields, data, true, `Inspect global fields with getGlobalSchema("${slug}").`);
          return propose({ type: 'updateGlobal', global: slug, data }, summary);
        }),
    }),
  };

  // Convert custom developer tools if provided in config.ai.tools
  const customTools: Record<string, any> = {};
  if (config.ai?.tools) {
    for (const [toolName, toolDef] of Object.entries(config.ai.tools)) {
      const schema = toolDef.inputSchema || toolDef.parameters || z.object({});
      customTools[toolName] = tool({
        description: toolDef.description,
        inputSchema: schema,
        execute: async (args: any) => {
          return withTimeout(
            Promise.resolve(toolDef.execute(args, context)),
            10000,
            toolName
          );
        },
      });
    }
  }

  return {
    ...builtInTools,
    ...customTools,
  };
}
