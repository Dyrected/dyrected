import type {
  AuthenticatedUser,
  DeclarativeHookExpression,
  Field,
  FieldAfterReadHook,
  FieldAfterReadHookArgs,
  FieldBeforeChangeHook,
  FieldBeforeChangeHookArgs,
  ReadonlyDatabaseAdapter,
} from "../types/index.js";
import jexl from "jexl";
import { sanitizeRichText } from "./rich-text-sanitizer.js";
import {
  defaultFunctionRuntime,
  type FunctionRef,
  type FunctionRuntime,
  type FunctionSurface,
} from "../runtime/function-runtime.js";
import {
  assertValidDeclarativeHookExpression,
  assertValidDeclarativeHookResult,
} from "./declarative-hooks.js";

// Internal loose type used by the hook runner.
// Using `any` for the parameter type is intentional — TypeScript's function
// parameter contravariance would otherwise prevent specific hook types
// (CollectionBeforeChangeHook, etc.) from being assigned here.
type AnyHookFn = (args: any) => any;
type AnyHook = AnyHookFn | DeclarativeHookExpression | FunctionRef;

type AnyFieldBeforeChangeHook = FieldBeforeChangeHook<
  unknown,
  Record<string, unknown>
>;
type AnyFieldAfterReadHook = FieldAfterReadHook<
  unknown,
  Record<string, unknown>
>;

/**
 * Run a list of hook functions sequentially.
 *
 * Each hook receives the output of the previous hook merged back into the
 * original `args`. When a hook returns a non-undefined value it becomes the
 * `data` / `doc` for the next hook in the chain.
 *
 * Pass `{ isolated: true }` for hooks that run **after** a DB write has already
 * been committed (`afterChange`, `afterDelete`). In isolated mode each hook is
 * wrapped in a try/catch so a failing side-effect (email, webhook, etc.) never
 * surfaces as an HTTP 500 to the caller — the write already succeeded.
 */
export async function runCollectionHooks(
  hooks: AnyHook[] | undefined,
  args: {
    data?: unknown;
    doc?: unknown;
    query?: unknown;
    user?: unknown;
    req?: unknown;
    db?: unknown;
    operation?: "create" | "update" | "delete";
    [key: string]: unknown;
  },
  options: {
    isolated?: boolean;
    surface?:
      | "collection.beforeRead"
      | "collection.afterRead"
      | "collection.beforeChange"
      | "global.beforeRead"
      | "global.afterRead"
      | "global.beforeChange";
    path?: string;
    /** Where the functions run. Defaults to calling them in-process. */
    runtime?: FunctionRuntime;
    /** Which lifecycle point this is, for runtimes that apply per-surface budgets. Defaults to `surface`. */
    invocationSurface?: FunctionSurface;
    collection?: string;
    global?: string;
  } = {},
): Promise<any> {
  const runtime = options.runtime ?? defaultFunctionRuntime;
  if (!hooks || hooks.length === 0) {
    return args.data ?? args.doc ?? args.query ?? undefined;
  }

  const payloadKey =
    args.data !== undefined
      ? "data"
      : args.doc !== undefined
        ? "doc"
        : "query" in args
          ? "query"
          : undefined;
  let currentPayload =
    payloadKey === undefined ? undefined : (args[payloadKey] as unknown);

  for (const hook of hooks) {
    try {
      const hookArgs = {
        ...args,
        ...(payloadKey !== undefined ? { [payloadKey]: currentPayload } : {}),
      };
      const result =
        typeof hook === "string"
          ? await (() => {
              if (options.surface) {
                assertValidDeclarativeHookExpression(
                  hook,
                  options.surface,
                  options.path ?? options.surface,
                );
              }
              return jexl.eval(hook, hookArgs);
            })()
          : await runtime.invoke(hook, [hookArgs], {
              surface: options.invocationSurface ?? options.surface ?? "collection.beforeChange",
              path: options.path,
              collection: options.collection,
              global: options.global,
              operation: typeof args.operation === "string" ? args.operation : undefined,
            });

      if (result !== undefined) {
        if (typeof hook === "string" && options.surface) {
          assertValidDeclarativeHookResult(
            result,
            options.surface,
            options.path ?? options.surface,
          );
        }
        currentPayload =
          typeof hook === "string" &&
          currentPayload &&
          typeof currentPayload === "object" &&
          !Array.isArray(currentPayload) &&
          result &&
          typeof result === "object" &&
          !Array.isArray(result)
            ? {
                ...(currentPayload as Record<string, unknown>),
                ...(result as Record<string, unknown>),
              }
            : result;
      }
    } catch (err) {
      if (options.isolated) {
        console.error("Side-effect hook failed after a successful write", err);
      } else {
        throw err;
      }
    }
  }

  return currentPayload;
}

/**
 * Execute field-level `beforeChange` hooks recursively on a data payload.
 *
 * Traverses `array`, `object`, and `blocks` fields depth-first so that nested
 * field hooks fire on every item automatically.
 */
/**
 * Facts about where a field hook is running, passed to every hook in the tree.
 * `collection` is the slug of the collection (or global) the document belongs
 * to, so one reusable hook can behave differently per collection.
 */
export interface FieldHookScope {
  collection?: string;
}

export async function executeFieldBeforeChange(
  fields: Field[],
  data: Record<string, unknown>,
  originalDoc: Record<string, unknown> | null,
  user: unknown,
  db?: unknown,
  pathPrefix = "",
  scope?: FieldHookScope,
  runtime: FunctionRuntime = defaultFunctionRuntime,
): Promise<Record<string, unknown>> {
  if (!data || typeof data !== "object") return data;

  const result = { ...data };

  for (const field of fields) {
    // A `row` only lays its fields out side by side; they live at this level of
    // the document, so run them against the same data.
    if (field.type === "row" && field.fields) {
      Object.assign(
        result,
        await executeFieldBeforeChange(
          field.fields,
          result,
          originalDoc,
          user,
          db,
          pathPrefix,
          scope,
          runtime,
        ),
      );
      continue;
    }

    if (!field.name) continue;
    const fieldPath = pathPrefix ? `${pathPrefix}.${field.name}` : field.name;

    const value = result[field.name];
    const origValue = originalDoc?.[field.name];

    let updatedValue = value;

    // Rich text is HTML that sites render unescaped, so clean it before any
    // hook sees it. Hooks then work with, and can only add to, safe markup.
    if (
      field.type === "richText" &&
      typeof updatedValue === "string" &&
      field.sanitize !== false
    ) {
      updatedValue = sanitizeRichText(updatedValue, field.features);
      result[field.name] = updatedValue;
    }

    if (field.hooks?.beforeChange) {
      for (const hook of field.hooks.beforeChange) {
        const hookArgs: FieldBeforeChangeHookArgs<
          unknown,
          Record<string, unknown>
        > = {
          value: updatedValue,
          originalDoc: originalDoc ?? undefined,
          data: result,
          user: user as AuthenticatedUser | undefined,
          db: db as ReadonlyDatabaseAdapter,
          collection: scope?.collection,
        };
        updatedValue =
          typeof hook === "string"
            ? await (() => {
                assertValidDeclarativeHookExpression(
                  hook,
                  "field.beforeChange",
                  fieldPath,
                );
                return jexl.eval(hook, hookArgs);
              })()
            : await runtime.invoke(hook as unknown as AnyFieldBeforeChangeHook, [hookArgs], {
                surface: "field.beforeChange",
                path: fieldPath,
              });
      }
      result[field.name] = updatedValue;
    }

    // Recurse into nested structures
    if (updatedValue !== undefined && updatedValue !== null) {
      if (field.type === "object" && field.fields) {
        result[field.name] = await executeFieldBeforeChange(
          field.fields,
          updatedValue as Record<string, unknown>,
          origValue as Record<string, unknown> | null,
          user,
          db,
          fieldPath,
          scope,
          runtime,
        );
      } else if (
        field.type === "array" &&
        field.fields &&
        Array.isArray(updatedValue)
      ) {
        const arrayResult: unknown[] = [];
        for (let i = 0; i < updatedValue.length; i++) {
          const item = updatedValue[i] as Record<string, unknown>;
          const origItem = Array.isArray(origValue)
            ? (origValue[i] as Record<string, unknown> | null)
            : null;
          arrayResult.push(
            await executeFieldBeforeChange(
              field.fields,
              item,
              origItem,
              user,
              db,
              fieldPath,
              scope,
              runtime,
            ),
          );
        }
        result[field.name] = arrayResult;
      } else if (
        field.type === "blocks" &&
        field.blocks &&
        Array.isArray(updatedValue)
      ) {
        const blocksResult: unknown[] = [];
        for (let i = 0; i < updatedValue.length; i++) {
          const blockData = updatedValue[i] as Record<string, unknown>;
          const origBlock = Array.isArray(origValue)
            ? (origValue[i] as Record<string, unknown> | null)
            : null;
          const blockConfig = field.blocks.find(
            (b) => b.slug === blockData.blockType,
          );
          if (blockConfig) {
            blocksResult.push(
              await executeFieldBeforeChange(
                blockConfig.fields,
                blockData,
                origBlock,
                user,
                db,
                fieldPath,
                scope,
                runtime,
              ),
            );
          } else {
            blocksResult.push(blockData);
          }
        }
        result[field.name] = blocksResult;
      }
    }
  }

  return result;
}

/**
 * Execute field-level `afterRead` hooks recursively on a document.
 *
 * Traverses `array`, `object`, and `blocks` fields depth-first so that nested
 * field hooks fire on every item automatically.
 */
export async function executeFieldAfterRead(
  fields: Field[],
  doc: Record<string, unknown>,
  user: unknown,
  db?: unknown,
  scope?: FieldHookScope,
  runtime: FunctionRuntime = defaultFunctionRuntime,
  pathPrefix = "",
): Promise<Record<string, unknown>> {
  if (!doc || typeof doc !== "object") return doc;

  const result = { ...doc };

  for (const field of fields) {
    if (!field.name) continue;
    const fieldPath = pathPrefix ? `${pathPrefix}.${field.name}` : field.name;

    const value = result[field.name];

    let updatedValue = value;
    if (field.hooks?.afterRead) {
      for (const hook of field.hooks.afterRead) {
        const typedHook = hook as unknown as AnyFieldAfterReadHook;
        const hookArgs: FieldAfterReadHookArgs<
          unknown,
          Record<string, unknown>
        > = {
          value: updatedValue,
          doc: result,
          user: user as AuthenticatedUser | undefined,
          db: db as ReadonlyDatabaseAdapter,
          collection: scope?.collection,
        };
        updatedValue = await runtime.invoke(typedHook, [hookArgs], {
          surface: "field.afterRead",
          path: fieldPath,
        });
      }
      result[field.name] = updatedValue;
    }

    // Recurse into nested structures
    if (updatedValue !== undefined && updatedValue !== null) {
      if (field.type === "object" && field.fields) {
        result[field.name] = await executeFieldAfterRead(
          field.fields,
          updatedValue as Record<string, unknown>,
          user,
          db,
          scope,
          runtime,
          fieldPath,
        );
      } else if (
        field.type === "array" &&
        field.fields &&
        Array.isArray(updatedValue)
      ) {
        const arrayResult: unknown[] = [];
        for (const item of updatedValue) {
          arrayResult.push(
            await executeFieldAfterRead(
              field.fields,
              item as Record<string, unknown>,
              user,
              db,
              scope,
              runtime,
              fieldPath,
            ),
          );
        }
        result[field.name] = arrayResult;
      } else if (
        field.type === "blocks" &&
        field.blocks &&
        Array.isArray(updatedValue)
      ) {
        const blocksResult: unknown[] = [];
        for (const blockData of updatedValue) {
          const typedBlock = blockData as Record<string, unknown>;
          const blockConfig = field.blocks.find(
            (b) => b.slug === typedBlock.blockType,
          );
          if (blockConfig) {
            blocksResult.push(
              await executeFieldAfterRead(
                blockConfig.fields,
                typedBlock,
                user,
                db,
                scope,
                runtime,
                fieldPath,
              ),
            );
          } else {
            blocksResult.push(blockData);
          }
        }
        result[field.name] = blocksResult;
      }
    }
  }

  return result;
}
