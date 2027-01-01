import { matchesWhere } from "./where-match.js";
import type {
  HookRequestContext,
  Field,
  DyrectedConfig,
  AuthenticatedUser,
} from "../types/index.js";
import type {
  AccessFunctionArgs,
  AccessRule,
} from "../types/access.js";
import { resolveAccess } from "../auth/access.js";

type RequestLike = {
  query: () => Record<string, string>;
  header: () => Record<string, string>;
  raw?: Request;
};

type AccessArgs<TDoc extends object = Record<string, unknown>> =
  AccessFunctionArgs<TDoc> & {
    id?: string;
  };

export function toHookRequestContext(req: RequestLike): HookRequestContext {
  return {
    query: req.query(),
    headers: req.header(),
    raw: req.raw,
  };
}

export async function resolveBooleanAccess<
  TDoc extends object = Record<string, unknown>,
>(
  config: DyrectedConfig,
  access: AccessRule<TDoc> | undefined | null,
  args: AccessArgs<TDoc>,
): Promise<boolean> {
  const result = await resolveAccess(config, access, args);
  if (result === undefined) return true;
  return typeof result === "boolean" ? result : false;
}

/**
 * How far a rule reaches when no single record is in hand, for example before
 * listing the trash or emptying it.
 *
 * - `"all"`: the rule allows everyone it is asked about (a plain `true`, or no rule).
 * - `"none"`: the rule refuses outright.
 * - `"per-record"`: the rule is a query constraint such as a tenant filter. It
 *   cannot be decided without a record, so the caller must check each record.
 */
export async function resolveAccessScope<
  TDoc extends object = Record<string, unknown>,
>(
  config: DyrectedConfig,
  access: AccessRule<TDoc> | undefined | null,
  args: AccessArgs<TDoc>,
): Promise<"all" | "none" | "per-record"> {
  const result = await resolveAccess(config, access, args);
  if (result === undefined) return "all";
  if (typeof result === "boolean") return result ? "all" : "none";
  return "per-record";
}

export async function matchesAccessConstraint(
  config: DyrectedConfig,
  collection: string,
  id: string,
  constraint: Record<string, unknown>,
): Promise<boolean> {
  if (!config.db) return false;

  const match = await config.db.find({
    collection,
    where: { AND: [{ id: { equals: id } }, constraint] },
    limit: 1,
  });

  return match.total > 0;
}

export async function resolveCollectionAccess<
  TDoc extends object = Record<string, unknown>,
>(
  config: DyrectedConfig,
  collection: string,
  action: "read" | "create" | "update" | "delete",
  access: AccessRule<TDoc> | undefined | null,
  args: AccessArgs<TDoc> & {
    id?: string;
    /**
     * The record is in the trash, so it is no longer in its collection and a
     * query constraint cannot be looked up in the database. Match the constraint
     * against `doc` (its snapshot) in memory instead.
     */
    inTrash?: boolean;
  },
): Promise<{ allowed: boolean; constraint?: Record<string, unknown> }> {
  const result = await resolveAccess(config, access, args);
  if (result === undefined) return { allowed: true };
  if (typeof result === "boolean") return { allowed: result };

  if (action === "read" && !args.id) {
    return { allowed: true, constraint: result };
  }

  if (args.inTrash) {
    return { allowed: matchesWhere(args.doc as Record<string, unknown> | undefined, result) };
  }

  if (!args.id) {
    return { allowed: false };
  }

  return {
    allowed: await matchesAccessConstraint(config, collection, args.id, result),
  };
}

type FieldAccessContext = {
  config: DyrectedConfig;
  fields: Field[];
  user: AuthenticatedUser | undefined;
  req: HookRequestContext;
  doc?: Record<string, unknown>;
  data?: Record<string, unknown>;
  id?: string;
  /** Which write is being checked. `create` uses the field's `create` rule (falling back to `update`); anything else uses `update`. Defaults to `update`. */
  operation?: "create" | "update";
  /** Set while reading inside an object, array or block, where these names are the app's own. */
  nested?: boolean;
};

function resolveFieldAccessId(context: FieldAccessContext): string | undefined {
  const candidate = context.id ?? context.doc?.id ?? context.data?.id;
  return typeof candidate === "string" && candidate.length > 0
    ? candidate
    : undefined;
}

/** Bookkeeping a visitor has no use for. A field of the same name with its own `access.read` is left to that rule. */
export const HIDDEN_FROM_VISITORS = ["createdBy", "updatedBy", "provider_metadata"];

export async function applyFieldReadAccess(
  context: FieldAccessContext,
  doc: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!doc || typeof doc !== "object") return doc;

  let result = { ...doc };

  if (!context.user && !context.nested) {
    for (const key of HIDDEN_FROM_VISITORS) {
      const declared = context.fields
        .flatMap((field): Field[] => (field.type === "row" && field.fields ? field.fields : [field]))
        .find((field) => field.name === key);
      if (declared?.access?.read === undefined) delete result[key];
    }
  }

  for (const field of context.fields) {
    if (field.type === "row" && field.fields) {
      // Replaced, not merged: merging would put back what the row's own rules just removed.
      result = await applyFieldReadAccess(
        { ...context, fields: field.fields, nested: true },
        result,
      );
      continue;
    }

    if (!field.name) continue;

    const value = result[field.name];
    const canRead = await resolveBooleanAccess(
      context.config,
      field.access?.read,
      {
        user: context.user,
        req: context.req,
        doc: context.doc,
        data: context.data,
        id: resolveFieldAccessId(context),
      },
    );

    if (!canRead) {
      delete result[field.name];
      continue;
    }

    if (value === undefined || value === null) continue;

    if (
      field.type === "object" &&
      field.fields &&
      typeof value === "object" &&
      !Array.isArray(value)
    ) {
      result[field.name] = await applyFieldReadAccess(
        { ...context, fields: field.fields, nested: true },
        value as Record<string, unknown>,
      );
      continue;
    }

    if (field.type === "array" && field.fields && Array.isArray(value)) {
      const childFields = field.fields;
      result[field.name] = await Promise.all(
        value.map((item) =>
          typeof item === "object" && item !== null
            ? applyFieldReadAccess(
                { ...context, fields: childFields, nested: true },
                item as Record<string, unknown>,
              )
            : item,
        ),
      );
      continue;
    }

    if (field.type === "blocks" && field.blocks && Array.isArray(value)) {
      result[field.name] = await Promise.all(
        value.map(async (item) => {
          if (typeof item !== "object" || item === null) return item;
          const typedItem = item as Record<string, unknown>;
          const block = field.blocks?.find(
            (candidate) => candidate.slug === typedItem.blockType,
          );
          if (!block || !block.fields) return item;
          return applyFieldReadAccess(
            { ...context, fields: block.fields, nested: true },
            typedItem,
          );
        }),
      );
    }
  }

  return result;
}

/**
 * Names of the top-level fields present in `before` that are missing from
 * `after`. Used right after {@link applyFieldWriteAccess} to report which
 * fields a caller sent but was not allowed to write.
 */
export function droppedFieldNames(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): string[] {
  if (!before || typeof before !== "object") return [];
  return Object.keys(before).filter((key) => !(key in (after ?? {})));
}

/**
 * Tells the caller which fields of their request were ignored because field
 * access did not let them write them, via the `x-dyrected-ignored-fields`
 * header (a comma-separated list). Sends nothing when no field was dropped.
 *
 * A header, not a body property, so a document is never polluted and a field
 * that happens to be called `ignoredFields` cannot clash with it.
 */
export function setIgnoredFieldsHeader(
  c: { header: (name: string, value: string) => void },
  names: string[],
): void {
  if (names.length === 0) return;
  c.header("x-dyrected-ignored-fields", names.join(","));
}

export async function applyFieldWriteAccess(
  context: FieldAccessContext,
  data: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!data || typeof data !== "object") return data;

  let result = { ...data };

  for (const field of context.fields) {
    if (field.type === "row" && field.fields) {
      // Replaced, not merged: merging would put back what the row's own rules just removed.
      result = await applyFieldWriteAccess(
        { ...context, fields: field.fields },
        result,
      );
      continue;
    }

    if (!field.name || !(field.name in result)) continue;

    // On create, the field's `create` rule governs the write, falling back to
    // `update` when it is not set. On update (the default), `update` governs.
    const writeRule =
      context.operation === "create"
        ? (field.access?.create ?? field.access?.update)
        : field.access?.update;

    const canWrite = await resolveBooleanAccess(context.config, writeRule, {
      user: context.user,
      req: context.req,
      doc: context.doc,
      data: context.data,
      id: resolveFieldAccessId(context),
    });

    if (!canWrite) {
      delete result[field.name];
      continue;
    }

    const value = result[field.name];
    if (value === undefined || value === null) continue;

    if (
      field.type === "object" &&
      field.fields &&
      typeof value === "object" &&
      !Array.isArray(value)
    ) {
      result[field.name] = await applyFieldWriteAccess(
        { ...context, fields: field.fields },
        value as Record<string, unknown>,
      );
      continue;
    }

    if (field.type === "array" && field.fields && Array.isArray(value)) {
      const childFields = field.fields;
      result[field.name] = await Promise.all(
        value.map((item) =>
          typeof item === "object" && item !== null
            ? applyFieldWriteAccess(
                { ...context, fields: childFields },
                item as Record<string, unknown>,
              )
            : item,
        ),
      );
      continue;
    }

    if (field.type === "blocks" && field.blocks && Array.isArray(value)) {
      result[field.name] = await Promise.all(
        value.map(async (item) => {
          if (typeof item !== "object" || item === null) return item;
          const typedItem = item as Record<string, unknown>;
          const block = field.blocks?.find(
            (candidate) => candidate.slug === typedItem.blockType,
          );
          if (!block || !block.fields) return item;
          return applyFieldWriteAccess(
            { ...context, fields: block.fields },
            typedItem,
          );
        }),
      );
    }
  }

  return result;
}

export function mergeWhereConstraint(
  where: Record<string, unknown> | undefined,
  constraint: Record<string, unknown>,
): Record<string, unknown> {
  return where ? { AND: [where, constraint] } : constraint;
}
