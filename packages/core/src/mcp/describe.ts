import type { Block, CollectionConfig, DyrectedConfig, Field, GlobalConfig } from "../types/index.js";
import { resolveFieldBlocks } from "../utils/validate-blocks.js";
import { resolveTrashConfig } from "../trash.js";
import { publishedStateName } from "../workflows.js";

type Described = Record<string, unknown>;

/** A field as an agent needs it: what to send, what is allowed, and what people call it. */
function describeField(field: Field, blocks: ReadonlyArray<Block> | undefined, depth: number): Described {
  const record = field as Record<string, any>;
  const out: Described = { name: record.name, type: record.type };
  for (const key of ["label", "required", "unique", "relationTo", "hasMany", "minRows", "maxRows", "maxLength", "minLength"]) {
    if (record[key] !== undefined) out[key] = record[key];
  }
  if (record.admin?.description) out.description = record.admin.description;
  if (Array.isArray(record.options)) out.options = record.options;
  if (record.admin?.allowNewOptions) out.allowNewOptions = true;
  if (Array.isArray(record.fields) && depth < 6) out.fields = describeFields(record.fields, blocks, depth + 1);
  if (record.type === "blocks" && depth < 6) {
    out.blocks = resolveFieldBlocks(field, blocks).map((block) => ({
      blockType: block.slug,
      label: (block as Record<string, any>).labels?.singular ?? block.slug,
      variants: block.variants?.map((variant) => variant.slug),
      fields: describeFields(block.fields ?? [], blocks, depth + 1),
    }));
  }
  if (record.type === "richText") out.format = "HTML string";
  if (record.type === "money") out.format = "whole number of minor units (cents)";
  return out;
}

export function describeFields(fields: ReadonlyArray<Field>, blocks?: ReadonlyArray<Block>, depth = 0): Described[] {
  return fields.flatMap((field) => {
    const record = field as Record<string, any>;
    if (record.type === "row" && Array.isArray(record.fields)) return describeFields(record.fields, blocks, depth);
    if (record.type === "join" || record.name === "password") return [];
    return [describeField(field, blocks, depth)];
  });
}

export function describeCollection(config: DyrectedConfig, collection: CollectionConfig) {
  const workflow = collection.workflow;
  return {
    slug: collection.slug,
    label: collection.labels?.singular || collection.labels?.plural || collection.slug,
    useAsTitle: collection.admin?.useAsTitle,
    isMedia: Boolean(collection.upload),
    hasTrash: resolveTrashConfig(collection, config).enabled,
    hasWorkflow: Boolean(workflow),
    hasAudit: Boolean(collection.audit),
    workflow: workflow
      ? {
          states: workflow.states.map((state) => ({ name: state.name, label: state.label, live: state.name === publishedStateName(workflow) })),
          transitions: workflow.transitions.map((t) => ({ name: t.name, label: t.label, from: t.from, to: t.to })),
        }
      : undefined,
    fields: describeFields(collection.fields, config.blocks),
  };
}

export function describeGlobal(config: DyrectedConfig, global: GlobalConfig) {
  return {
    slug: global.slug,
    label: global.label || global.slug,
    hasAudit: Boolean((global as { audit?: boolean }).audit),
    fields: describeFields(global.fields, config.blocks),
  };
}
