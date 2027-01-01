import type {
  AccessPolicyResolver,
  AuthenticatedUser,
  AuthConfig,
  Block,
  CollectionConfig,
  DyrectedConfig,
  Field,
  FieldType,
  GlobalConfig,
  InferDocShape,
  Prettify,
  RelationshipField,
  ImageField,
  ImageFieldAdmin,
  JoinField,
  DateField,
  DateTimeField,
  TextField,
  SelectField,
  MultiSelectField,
  SystemDocFields,
  AuthDocFields,
  UploadDocFields,
} from "./types/index.js";
import { asCollection } from "./types/readonly-fix.js";
import { applyPlugins } from "./plugins/apply.js";

type TopLevelFieldName<TFields extends readonly Field[]> = Extract<TFields[number], { name: string }>["name"];

type InvalidReference<TLabel extends string, TReceived, TExpected extends string> = {
  __dyrected_error__: `Invalid ${TLabel}`;
  __dyrected_received__: TReceived;
  __dyrected_expected__: TExpected;
};

type TypedReference<TValue, TExpected extends string, TLabel extends string> = TValue extends undefined
  ? undefined
  : TValue extends TExpected
    ? TValue
    : InvalidReference<TLabel, TValue, TExpected>;

type TypedReferenceList<TValue, TExpected extends string, TLabel extends string> = TValue extends readonly unknown[]
  ? {
      [K in keyof TValue]: TypedReference<TValue[K], TExpected, TLabel>;
    }
  : InvalidReference<`${TLabel} list`, TValue, TExpected>;

type TypedCollectionAdmin<
  TFields extends readonly Field[],
  TDoc extends object,
  TAdmin extends NonNullable<CollectionConfig<TDoc>["admin"]> | undefined,
> = Omit<NonNullable<CollectionConfig<TDoc>["admin"]>, "useAsTitle" | "defaultColumns" | "searchableFields"> & {
  useAsTitle?: TypedReference<
    PropertyType<NonNullable<TAdmin>, "useAsTitle">,
    TopLevelFieldName<TFields>,
    "field name"
  >;
  defaultColumns?: TypedReferenceList<
    PropertyType<NonNullable<TAdmin>, "defaultColumns">,
    TopLevelFieldName<TFields>,
    "field name"
  >;
  searchableFields?: TypedReferenceList<
    PropertyType<NonNullable<TAdmin>, "searchableFields">,
    TopLevelFieldName<TFields>,
    "field name"
  >;
};

type TypedNestedFieldAdmin<
  TFields extends readonly Field[],
  TAdmin extends NonNullable<Field["admin"]> | undefined,
> = Omit<NonNullable<Field["admin"]>, "useAsTitle"> & {
  useAsTitle?: TypedReference<
    PropertyType<NonNullable<TAdmin>, "useAsTitle">,
    TopLevelFieldName<TFields>,
    "field name"
  >;
};

type PropertyType<T, K extends PropertyKey> = T extends {
  [P in K]?: infer V;
}
  ? V
  : never;

type PolicyNames<TPolicies> = Extract<keyof NonNullable<TPolicies>, string>;

type TypedPolicyReference<TPolicyNames extends string, TPolicy extends string | undefined> = {
  policy: TypedReference<TPolicy, TPolicyNames, "policy name">;
  params?: Record<string, unknown>;
};

type TypedAccessRule<TRule, TPolicyNames extends string> =
  | Exclude<TRule, { policy: string }>
  | TypedPolicyReference<TPolicyNames, Extract<PropertyType<TRule, "policy">, string>>;

type RetypeAccessObject<TAccess, TKeys extends PropertyKey, TPolicyNames extends string> = TAccess extends object
  ? Omit<TAccess, Extract<TKeys, keyof TAccess>> & {
      [K in Extract<TKeys, keyof TAccess>]?: TypedAccessRule<PropertyType<TAccess, K>, TPolicyNames>;
    }
  : TAccess;

type TypedFieldAccess<TAccess, TPolicyNames extends string> = RetypeAccessObject<
  TAccess,
  "read" | "create" | "update",
  TPolicyNames
>;

type TypedCollectionAccess<TAccess, TPolicyNames extends string> = RetypeAccessObject<
  TAccess,
  "read" | "create" | "update" | "delete" | "readAudit",
  TPolicyNames
>;

type TypedGlobalAccess<TAccess, TPolicyNames extends string> = RetypeAccessObject<
  TAccess,
  "read" | "update",
  TPolicyNames
>;

type SlugOf<T> = T extends { slug: infer TSlug extends string } ? TSlug : never;

type CollectionSlug<TCollections extends readonly unknown[]> = SlugOf<TCollections[number]>;

type BlockSlug<TBlocks extends readonly unknown[]> = SlugOf<TBlocks[number]>;

type UploadCollectionSlug<TCollections extends readonly unknown[]> = SlugOf<
  Extract<TCollections[number], { upload: unknown }>
>;

type AuthCollectionSlug<TCollections extends readonly unknown[]> = SlugOf<
  Extract<TCollections[number], { auth: unknown }>
>;

type CollectionBySlug<TCollections extends readonly unknown[], TSlug extends string> = Extract<
  TCollections[number],
  { slug: TSlug }
>;

type CollectionFieldNamesBySlug<TCollections extends readonly unknown[], TSlug extends string> =
  CollectionBySlug<TCollections, TSlug> extends {
    fields: infer TFields extends readonly Field[];
  }
    ? TopLevelFieldName<TFields>
    : never;

type WorkflowStateName<TWorkflow> = TWorkflow extends {
  states: infer TStates extends readonly unknown[];
}
  ? Extract<TStates[number], { name: string }>["name"]
  : never;

type TypedWorkflowStateValue<TValue, TWorkflow> = TValue extends readonly unknown[]
  ? {
      [K in keyof TValue]: TypedReference<TValue[K], WorkflowStateName<TWorkflow>, "workflow state name">;
    }
  : TypedReference<TValue, WorkflowStateName<TWorkflow>, "workflow state name">;

type TypedWorkflowTransition<TTransition, TWorkflow> = Omit<TTransition, "from" | "to"> & {
  from: TypedWorkflowStateValue<PropertyType<TTransition, "from">, TWorkflow>;
  to: TypedReference<PropertyType<TTransition, "to">, WorkflowStateName<TWorkflow>, "workflow state name">;
};

type TypedWorkflow<TWorkflow> = TWorkflow extends {
  transitions: infer TTransitions extends readonly unknown[];
}
  ? Omit<TWorkflow, "initialState" | "draftState" | "transitions"> & {
      initialState: TypedReference<
        PropertyType<TWorkflow, "initialState">,
        WorkflowStateName<TWorkflow>,
        "workflow state name"
      >;
      draftState?: TypedReference<
        PropertyType<TWorkflow, "draftState">,
        WorkflowStateName<TWorkflow>,
        "workflow state name"
      >;
      transitions: {
        [K in keyof TTransitions]: TypedWorkflowTransition<TTransitions[K], TWorkflow>;
      };
    }
  : TWorkflow;

type TypedBlockForConfig<
  TBlock extends Block,
  TCollections extends readonly unknown[],
  TRootBlocks extends readonly Block[],
  TPolicyNames extends string,
> = Omit<TBlock, "fields"> & {
  fields: TBlock["fields"] extends readonly Field[]
    ? TypedFields<TBlock["fields"], TCollections, TRootBlocks, TPolicyNames>
    : TBlock["fields"];
};

type TypedBlocksForConfig<
  TBlocks extends readonly Block[],
  TCollections extends readonly unknown[],
  TRootBlocks extends readonly Block[],
  TPolicyNames extends string,
> = {
  [K in keyof TBlocks]: TBlocks[K] extends Block
    ? TypedBlockForConfig<TBlocks[K], TCollections, TRootBlocks, TPolicyNames>
    : TBlocks[K];
};

type MutableOmit<T, K extends PropertyKey> = {
  [P in keyof T as P extends K ? never : P]: T[P];
};

type TypedFieldForConfig<
  TField extends Field,
  TCollections extends readonly unknown[],
  TBlocks extends readonly Block[],
  TPolicyNames extends string,
> = TField extends { type: "relationship" }
  ? MutableOmit<TField, "relationTo" | "access"> & {
      relationTo?: TypedReference<PropertyType<TField, "relationTo">, CollectionSlug<TCollections>, "collection slug">;
      access?: TypedFieldAccess<NonNullable<TField["access"]>, TPolicyNames>;
    }
  : TField extends { type: "image" }
    ? MutableOmit<TField, "relationTo" | "access"> & {
        relationTo?: TypedReference<
          PropertyType<TField, "relationTo">,
          UploadCollectionSlug<TCollections>,
          "upload collection slug"
        >;
        access?: TypedFieldAccess<NonNullable<TField["access"]>, TPolicyNames>;
      }
    : TField extends { type: "richText" }
      ? MutableOmit<TField, "uploadCollection" | "access"> & {
          uploadCollection?: TypedReference<
            PropertyType<TField, "uploadCollection">,
            UploadCollectionSlug<TCollections>,
            "upload collection slug"
          >;
          access?: TypedFieldAccess<NonNullable<TField["access"]>, TPolicyNames>;
        }
      : TField extends { type: "join" }
        ? MutableOmit<TField, "collection" | "on" | "access"> & {
            collection?: TypedReference<
              PropertyType<TField, "collection">,
              CollectionSlug<TCollections>,
              "collection slug"
            >;
            on?: TypedReference<
              PropertyType<TField, "on">,
              | CollectionFieldNamesBySlug<TCollections, Extract<PropertyType<TField, "collection">, string>>
              | TopLevelFieldName<
                  Extract<
                    CollectionBySlug<TCollections, CollectionSlug<TCollections>>,
                    { fields: readonly Field[] }
                  >["fields"]
                >,
              "field name"
            >;
            access?: TypedFieldAccess<NonNullable<TField["access"]>, TPolicyNames>;
          }
        : TField extends { type: "blocks" }
          ? MutableOmit<TField, "blocks" | "blockReferences" | "access"> & {
              blocks?: TField["blocks"] extends readonly Block[]
                ? TypedBlocksForConfig<TField["blocks"], TCollections, TBlocks, TPolicyNames>
                : TField["blocks"];
              blockReferences?: TypedReferenceList<
                PropertyType<TField, "blockReferences">,
                BlockSlug<TBlocks>,
                "block slug"
              >;
              access?: TypedFieldAccess<NonNullable<TField["access"]>, TPolicyNames>;
            }
          : TField extends {
                type: "array";
                fields: infer TSubFields extends readonly Field[];
              }
            ? MutableOmit<TField, "fields" | "access" | "admin"> & {
                fields: TypedFields<TSubFields, TCollections, TBlocks, TPolicyNames>;
                access?: TypedFieldAccess<NonNullable<TField["access"]>, TPolicyNames>;
                admin?: TypedNestedFieldAdmin<TSubFields, PropertyType<TField, "admin">>;
              }
            : TField extends {
                  type: "object";
                  fields: infer TSubFields extends readonly Field[];
                }
              ? MutableOmit<TField, "fields" | "access" | "admin"> & {
                  fields: TypedFields<TSubFields, TCollections, TBlocks, TPolicyNames>;
                  access?: TypedFieldAccess<NonNullable<TField["access"]>, TPolicyNames>;
                  admin?: TypedNestedFieldAdmin<TSubFields, PropertyType<TField, "admin">>;
                }
              : TField extends { fields: infer TSubFields extends readonly Field[] }
                ? MutableOmit<TField, "fields" | "access"> & {
                    fields: TypedFields<TSubFields, TCollections, TBlocks, TPolicyNames>;
                    access?: TypedFieldAccess<NonNullable<TField["access"]>, TPolicyNames>;
                  }
                : MutableOmit<TField, "access"> & {
                    access?: TypedFieldAccess<NonNullable<TField["access"]>, TPolicyNames>;
                  };

type TypedFields<
  TFields extends readonly Field[],
  TCollections extends readonly unknown[],
  TBlocks extends readonly Block[],
  TPolicyNames extends string,
> = {
  [K in keyof TFields]: TFields[K] extends Field
    ? TypedFieldForConfig<TFields[K], TCollections, TBlocks, TPolicyNames>
    : TFields[K];
};

type TypedCollectionForConfig<
  TCollection extends CollectionConfig<any>,
  TCollections extends readonly CollectionConfig<any>[],
  TBlocks extends readonly Block[],
  TPolicyNames extends string,
> = Omit<TCollection, "fields" | "access" | "workflow" | "views"> & {
  fields: TCollection["fields"] extends readonly Field[]
    ? TypedFields<TCollection["fields"], TCollections, TBlocks, TPolicyNames>
    : TCollection["fields"];
  access?: TypedCollectionAccess<NonNullable<TCollection["access"]>, TPolicyNames>;
  workflow?: TypedWorkflow<NonNullable<TCollection["workflow"]>>;
  views?: TCollection["views"];
};

type TypedCollections<
  TCollections extends readonly CollectionConfig<any>[],
  TAllCollections extends readonly CollectionConfig<any>[],
  TBlocks extends readonly Block[],
  TPolicyNames extends string,
> = {
  [K in keyof TCollections]: TCollections[K] extends CollectionConfig<any>
    ? TypedCollectionForConfig<TCollections[K], TAllCollections, TBlocks, TPolicyNames>
    : TCollections[K];
};

type TypedGlobalForConfig<
  TGlobal extends GlobalConfig<any>,
  TCollections extends readonly CollectionConfig<any>[],
  TBlocks extends readonly Block[],
  TPolicyNames extends string,
> = Omit<TGlobal, "fields" | "access"> & {
  fields: TGlobal["fields"] extends readonly Field[]
    ? TypedFields<TGlobal["fields"], TCollections, TBlocks, TPolicyNames>
    : TGlobal["fields"];
  access?: TypedGlobalAccess<NonNullable<TGlobal["access"]>, TPolicyNames>;
};

type TypedGlobals<
  TGlobals extends readonly GlobalConfig<any>[],
  TCollections extends readonly CollectionConfig<any>[],
  TBlocks extends readonly Block[],
  TPolicyNames extends string,
> = {
  [K in keyof TGlobals]: TGlobals[K] extends GlobalConfig<any>
    ? TypedGlobalForConfig<TGlobals[K], TCollections, TBlocks, TPolicyNames>
    : TGlobals[K];
};

type TypedAdminAuthConfig<TAdminAuth, TCollections extends readonly CollectionConfig<any>[]> = TAdminAuth extends object
  ? Omit<TAdminAuth, "collectionSlug"> & {
      collectionSlug?: TypedReference<
        PropertyType<TAdminAuth, "collectionSlug">,
        AuthCollectionSlug<TCollections>,
        "auth collection slug"
      >;
    }
  : TAdminAuth;

/**
 * Define a collection. When called without an explicit type argument, TypeScript
 * automatically infers the document shape from the `fields` array you provide —
 * no manual interface required:
 *
 * ```ts
 * export const Posts = defineCollection({
 *   slug: 'posts',
 *   fields: [
 *     defineTextField({ name: 'title', required: true }),
 *     defineSelectField({ name: 'status', options: ['draft', 'published'], required: true }),
 *   ],
 *   hooks: {
 *     beforeChange: [({ data }) => {
 *       // data is { title: string; status: 'draft' | 'published' } — fully inferred
 *     }],
 *   },
 * })
 * ```
 *
 * When you need a richer interface (e.g. with methods, JSDoc, or types that
 * can't be derived from fields), pass it explicitly:
 *
 * ```ts
 * interface Post { id: string; title: string; status: 'draft' | 'published' }
 *
 * export const Posts = defineCollection<Post>({ ... })
 * ```
 */
// Overload 1: auth collection — infer fields + add system + auth fields
export function defineCollection<
  const TSlug extends string,
  const TFields extends Field[],
  const TAdmin extends
    | NonNullable<
        CollectionConfig<Prettify<{ id: string } & InferDocShape<TFields> & SystemDocFields & AuthDocFields>>["admin"]
      >
    | undefined,
  const TConfig extends Omit<
    CollectionConfig<Prettify<{ id: string } & InferDocShape<TFields> & SystemDocFields & AuthDocFields>>,
    "fields" | "auth" | "admin"
  > & {
    slug: TSlug;
    fields: TFields;
    auth: true | AuthConfig;
    admin?: TypedCollectionAdmin<
      TFields,
      Prettify<{ id: string } & InferDocShape<TFields> & SystemDocFields & AuthDocFields>,
      TAdmin
    >;
  },
>(config: TConfig): TConfig;
// Overload 2: upload/media collection — infer fields + add system + upload fields
export function defineCollection<
  const TSlug extends string,
  const TFields extends Field[],
  const TAdmin extends
    | NonNullable<
        CollectionConfig<Prettify<{ id: string } & InferDocShape<TFields> & SystemDocFields & UploadDocFields>>["admin"]
      >
    | undefined,
  const TConfig extends Omit<
    CollectionConfig<Prettify<{ id: string } & InferDocShape<TFields> & SystemDocFields & UploadDocFields>>,
    "fields" | "upload" | "admin"
  > & {
    slug: TSlug;
    fields: TFields;
    upload: true;
    admin?: TypedCollectionAdmin<
      TFields,
      Prettify<{ id: string } & InferDocShape<TFields> & SystemDocFields & UploadDocFields>,
      TAdmin
    >;
  },
>(config: TConfig): TConfig;
// Overload 3: base collection — infer fields + add system fields
export function defineCollection<
  const TSlug extends string,
  const TFields extends Field[],
  const TAdmin extends
    | NonNullable<CollectionConfig<Prettify<{ id: string } & InferDocShape<TFields> & SystemDocFields>>["admin"]>
    | undefined,
  const TConfig extends Omit<
    CollectionConfig<Prettify<{ id: string } & InferDocShape<TFields> & SystemDocFields>>,
    "fields" | "admin"
  > & {
    slug: TSlug;
    fields: TFields;
    admin?: TypedCollectionAdmin<TFields, Prettify<{ id: string } & InferDocShape<TFields> & SystemDocFields>, TAdmin>;
  },
>(config: TConfig): TConfig;
// Overload 4: explicit TDoc
export function defineCollection<TDoc extends object, const TConfig extends CollectionConfig<TDoc>>(
  config: TConfig,
): TConfig;
// Implementation
export function defineCollection(config: unknown): unknown {
  return asCollection(config as CollectionConfig<any>);
}

/**
 * Define a global (singleton document). TypeScript automatically infers the
 * document shape from the `fields` array, or you can pass an explicit type:
 *
 * ```ts
 * // Inferred — no interface needed
 * export const Settings = defineGlobal({
 *   slug: 'site-settings',
 *   fields: [
 *     defineTextField({ name: 'siteName', required: true }),
 *     defineBooleanField({ name: 'maintenanceMode' }),
 *   ],
 *   hooks: {
 *     afterChange: [({ doc }) => {
 *       // doc.siteName is string, doc.maintenanceMode is boolean | undefined
 *       if (doc.maintenanceMode) alertOnCall()
 *     }],
 *   },
 * })
 *
 * // Explicit type
 * interface SiteSettings { siteName: string; maintenanceMode?: boolean }
 * export const Settings = defineGlobal<SiteSettings>({ ... })
 * ```
 */
// Overload 1: no explicit TDoc — infer from fields
export function defineGlobal<
  const TSlug extends string,
  const TFields extends Field[],
  const TConfig extends Omit<GlobalConfig<Prettify<InferDocShape<TFields>>>, "fields"> & {
    slug: TSlug;
    fields: TFields;
  },
>(config: TConfig): TConfig;
// Overload 2: explicit TDoc
export function defineGlobal<TDoc extends object, const TConfig extends GlobalConfig<TDoc>>(config: TConfig): TConfig;
// Implementation
export function defineGlobal(config: unknown): unknown {
  return config;
}

/**
 * Define the root Dyrected configuration.
 *
 * This is the single object passed to `createDyrectedApp`. It wires together
 * the database adapter, collections, globals, storage, email, and all other
 * server-level configuration.
 */
export function defineConfig<
  TUser extends AuthenticatedUser = AuthenticatedUser,
  const TBlocks extends readonly Block[] = [],
  const TCollections extends readonly CollectionConfig<any>[] = [],
  const TGlobals extends readonly GlobalConfig<any>[] = [],
  const TAdminAuth extends DyrectedConfig<TUser>["adminAuth"] | undefined = undefined,
  const TPolicies extends
    Record<string, AccessPolicyResolver<Record<string, unknown>, TUser> | string | boolean> | undefined = undefined,
>(
  config: Omit<DyrectedConfig<TUser>, "blocks" | "collections" | "globals" | "accessPolicies" | "adminAuth"> & {
    blocks?: TypedBlocksForConfig<TBlocks, TCollections, TBlocks, PolicyNames<TPolicies>>;
    collections: TypedCollections<TCollections, TCollections, TBlocks, PolicyNames<TPolicies>>;
    globals: TypedGlobals<TGlobals, TCollections, TBlocks, PolicyNames<TPolicies>>;
    accessPolicies?: TPolicies;
    adminAuth?: TypedAdminAuthConfig<TAdminAuth, TCollections>;
  },
): typeof config {
  // Applied here so everything that imports the config sees what plugins added.
  return applyPlugins(config as unknown as DyrectedConfig<any>) as unknown as typeof config;
}

/**
 * Define a single field of any type. This is an identity helper: it returns the
 * field unchanged at runtime but preserves the exact literal type, so document
 * shapes still infer correctly when the field is placed in a `defineCollection`
 * or `defineGlobal` `fields` array.
 *
 * Use it when you want autocomplete and type-checking on a field written on its
 * own — for example a shared field reused across collections:
 *
 * ```ts
 * const slug = defineField({ name: 'slug', type: 'text', required: true, unique: true })
 *
 * export const Posts = defineCollection({ slug: 'posts', fields: [slug, ...] })
 * ```
 *
 * For a field of a known type, prefer the dedicated helper (e.g.
 * {@link defineTextField}) so you don't have to repeat the `type`.
 */
export function defineField<const T extends Field>(field: T): T {
  return field;
}

/**
 * Define a {@link Block} for use in a `blocks` field. Identity helper that
 * preserves the block's literal type (slug + fields) so `blocks`-field values
 * stay fully inferred.
 *
 * ```ts
 * const Hero = defineBlock({
 *   slug: 'hero',
 *   fields: [defineTextField({ name: 'heading', required: true })],
 * })
 *
 * defineBlocksField({ name: 'layout', blocks: [Hero] })
 * ```
 */
export function defineBlock<const T extends Block>(block: T): T {
  return block;
}

/** The member of the {@link Field} union that has the given `type`. */
type FieldOfType<TType extends FieldType> = Extract<Field, { type: TType }>;

/**
 * Builds a typed identity helper for one field type. The returned function
 * accepts the field config without its `type` (autocompleted to that type's
 * shape), injects the `type`, and preserves literal inference for document
 * shapes. Used to generate the `define<Type>Field` helpers below.
 */
function createFieldDefiner<TType extends FieldType>(type: TType) {
  return <const T extends Omit<FieldOfType<TType>, "type">>(field: T): T & { type: TType } =>
    ({ ...field, type }) as T & { type: TType };
}

/** Define a `text` field. */
export const defineTextField = createFieldDefiner("text");
/** Define a `textarea` field. */
export const defineTextareaField = createFieldDefiner("textarea");
/** Define a `richText` field, including its editor `features` and `headingLevels`. */
export const defineRichTextField = createFieldDefiner("richText");
/** Define a `number` field. */
export const defineNumberField = createFieldDefiner("number");
/** Define a `money` field stored as integer minor units. */
export const defineMoneyField = createFieldDefiner("money");
/** Define a `boolean` field. */
export const defineBooleanField = createFieldDefiner("boolean");
/** Define a `date` field. */
export const defineDateField = createFieldDefiner("date");
/** Define a `datetime` field. */
export const defineDateTimeField = createFieldDefiner("datetime");
/** Define a `time` field. */
export const defineTimeField = createFieldDefiner("time");
/** Define a `select` field. */
export const defineSelectField = createFieldDefiner("select");
/** Define a `multiSelect` field. */
export const defineMultiSelectField = createFieldDefiner("multiSelect");
/** Define a `radio` field. */
export const defineRadioField = createFieldDefiner("radio");
/** Define an `array` field. */
export const defineArrayField = createFieldDefiner("array");
/** Define an `object` field. */
export const defineObjectField = createFieldDefiner("object");
/** Define a `json` field. */
export const defineJsonField = createFieldDefiner("json");
/** Define a `blocks` field. */
export const defineBlocksField = createFieldDefiner("blocks");
/** Define an `email` field. */
export const defineEmailField = createFieldDefiner("email");
/** Define a `url` field. */
export const defineUrlField = createFieldDefiner("url");
/** Define an `icon` field. */
export const defineIconField = createFieldDefiner("icon");
/** Define a `color` field (hex swatch + picker, stored as a hex string). */
export const defineColorField = createFieldDefiner("color");
/** Define a layout-only `row` field. */
export const defineRowField = createFieldDefiner("row");

/**
 * Extract valid collection slugs from a collection config array.
 * Used to type-safe `relationTo` and `collection` field properties.
 * @example
 * ```ts
 * type ValidSlugs = ExtractCollectionSlugs<typeof collections>;
 * // ValidSlugs = "posts" | "comments" | "users"
 * ```
 */
export type ExtractCollectionSlugs<TCollections extends readonly CollectionConfig<any>[]> = Extract<
  TCollections[number],
  { slug: string }
>["slug"];

/** Base relationship field definer (internal). */
const _defineRelationshipFieldBase = createFieldDefiner("relationship");
/** Base image field definer (internal). */
const _defineImageFieldBase = createFieldDefiner("image");
/** Base join field definer (internal). */
const _defineJoinFieldBase = createFieldDefiner("join");

/**
 * Define a `relationship` field with automatic slug inference from your collection config.
 * The `relationTo` parameter is type-checked at compile time against available collections.
 *
 * @example
 * ```ts
 * import { dyrectedSchema } from './schema';
 * type ValidSlugs = ExtractCollectionSlugs<typeof dyrectedSchema.collections>;
 *
 * defineRelationshipField<ValidSlugs>({
 *   name: 'author',
 *   relationTo: 'users',  // ✅ TypeScript validates against your collections
 * })
 * ```
 */
export function defineRelationshipField<
  TValidSlugs extends string = string,
  const T extends Omit<Omit<Parameters<typeof _defineRelationshipFieldBase>[0], "type">, "relationTo"> & {
    relationTo: TValidSlugs;
  } = any,
>(
  config: T,
): T & { type: "relationship"; relationTo: TValidSlugs };
export function defineRelationshipField(config: Parameters<typeof _defineRelationshipFieldBase>[0]): RelationshipField;
export function defineRelationshipField(config: any): any {
  return _defineRelationshipFieldBase(config);
}

/**
 * Define an `image` field with automatic slug inference from your collection config.
 * The `relationTo` parameter is type-checked at compile time against available collections.
 *
 * @example
 * ```ts
 * import { dyrectedSchema } from './schema';
 * type ValidSlugs = ExtractCollectionSlugs<typeof dyrectedSchema.collections>;
 *
 * defineImageField<ValidSlugs>({
 *   name: 'cover',
 *   relationTo: 'media',  // ✅ TypeScript validates against your collections
 * })
 * ```
 */
export function defineImageField<
  TValidSlugs extends string = string,
  const T extends Omit<Omit<Parameters<typeof _defineImageFieldBase>[0], "type">, "relationTo"> & {
    relationTo: TValidSlugs;
  } = any,
>(
  config: T,
): T & { type: "image"; relationTo: TValidSlugs };
export function defineImageField(config: Parameters<typeof _defineImageFieldBase>[0]): ImageField;
export function defineImageField(config: any): any {
  return _defineImageFieldBase(config);
}

/**
 * Define a `join` field with automatic slug inference from your collection config.
 * The `collection` parameter is type-checked at compile time against available collections.
 *
 * @example
 * ```ts
 * import { dyrectedSchema } from './schema';
 * type ValidSlugs = ExtractCollectionSlugs<typeof dyrectedSchema.collections>;
 *
 * defineJoinField<ValidSlugs>({
 *   name: 'post_comments',
 *   collection: 'posts',  // ✅ TypeScript validates against your collections
 *   on: 'comments',
 * })
 * ```
 */
export function defineJoinField<TValidSlugs extends string = string>(
  config: Omit<Omit<Parameters<typeof _defineJoinFieldBase>[0], "type">, "collection"> & {
    collection: TValidSlugs;
  },
): JoinField;
export function defineJoinField(config: Parameters<typeof _defineJoinFieldBase>[0]): JoinField;
export function defineJoinField(config: any): JoinField {
  return _defineJoinFieldBase(config) as JoinField;
}

export interface CreatedAtFieldOptions extends Partial<Omit<DateTimeField, "type">> {
  type?: "datetime" | "date";
}

/**
 * Define a `createdAt` timestamp field.
 * Defaults to `type: "datetime"`, `name: "createdAt"`, `label: "Created At"`, and `admin: { readOnly: true }`.
 *
 * @example
 * ```ts
 * defineCreatedAtField()
 * defineCreatedAtField({ name: "created_at", admin: { position: "sidebar" } })
 * ```
 */
export function defineCreatedAtField<
  const T extends CreatedAtFieldOptions = { name: "createdAt" },
>(
  config?: T,
): (T extends { type: "date" } ? DateField : DateTimeField) & {
  name: T extends { name: infer N extends string } ? N : "createdAt";
  type: T extends { type: infer Type extends "datetime" | "date" } ? Type : "datetime";
} {
  const type = (config?.type ?? "datetime") as any;
  const name = (config?.name ?? "createdAt") as any;
  return {
    name,
    label: "Created At",
    ...config,
    type,
    admin: {
      readOnly: true,
      ...config?.admin,
    },
  } as any;
}

export interface UpdatedAtFieldOptions extends Partial<Omit<DateTimeField, "type">> {
  type?: "datetime" | "date";
}

/**
 * Define an `updatedAt` timestamp field.
 * Defaults to `type: "datetime"`, `name: "updatedAt"`, `label: "Updated At"`, and `admin: { readOnly: true }`.
 *
 * @example
 * ```ts
 * defineUpdatedAtField()
 * defineUpdatedAtField({ name: "updated_at", admin: { position: "sidebar" } })
 * ```
 */
export function defineUpdatedAtField<
  const T extends UpdatedAtFieldOptions = { name: "updatedAt" },
>(
  config?: T,
): (T extends { type: "date" } ? DateField : DateTimeField) & {
  name: T extends { name: infer N extends string } ? N : "updatedAt";
  type: T extends { type: infer Type extends "datetime" | "date" } ? Type : "datetime";
} {
  const type = (config?.type ?? "datetime") as any;
  const name = (config?.name ?? "updatedAt") as any;
  return {
    name,
    label: "Updated At",
    ...config,
    type,
    admin: {
      readOnly: true,
      ...config?.admin,
    },
  } as any;
}

export interface CreatedByFieldOptions<TValidSlugs extends string = string>
  extends Partial<Omit<RelationshipField, "type" | "relationTo">> {
  type?: "relationship" | "text";
  relationTo?: TValidSlugs | TValidSlugs[];
}

/**
 * Define a `createdBy` audit user field.
 * Defaults to `type: "relationship"`, `name: "createdBy"`, `label: "Created By"`, `relationTo: "users"`, and `admin: { readOnly: true }`.
 * If `type: "text"` is specified, creates a read-only text field instead of a relationship.
 *
 * @example
 * ```ts
 * defineCreatedByField() // relationship to 'users'
 * defineCreatedByField({ relationTo: 'authors' }) // relationship to 'authors'
 * defineCreatedByField({ type: 'text' }) // text user identifier
 * ```
 */
export function defineCreatedByField<
  TValidSlugs extends string = string,
  const T extends CreatedByFieldOptions<TValidSlugs> = CreatedByFieldOptions<TValidSlugs>,
>(
  config?: T,
): (T extends { type: "text" } ? TextField : RelationshipField) & {
  name: T extends { name: infer N extends string } ? N : "createdBy";
  type: T extends { type: "text" } ? "text" : "relationship";
} {
  const name = (config?.name ?? "createdBy") as any;
  if (config?.type === "text") {
    const { type: _, ...rest } = config as any;
    return {
      name,
      label: "Created By",
      ...rest,
      type: "text",
      admin: {
        readOnly: true,
        ...rest?.admin,
      },
    } as any;
  }

  const { type: _, relationTo = "users", ...rest } = (config || {}) as any;
  return {
    name,
    label: "Created By",
    ...rest,
    type: "relationship",
    relationTo,
    admin: {
      readOnly: true,
      ...rest?.admin,
    },
    access: {
      update: () => false,
      ...rest?.access,
    },
  } as any;
}

export interface UpdatedByFieldOptions<TValidSlugs extends string = string>
  extends Partial<Omit<RelationshipField, "type" | "relationTo">> {
  type?: "relationship" | "text";
  relationTo?: TValidSlugs | TValidSlugs[];
}

/**
 * Define an `updatedBy` audit user field.
 * Defaults to `type: "relationship"`, `name: "updatedBy"`, `label: "Updated By"`, `relationTo: "users"`, and `admin: { readOnly: true }`.
 * If `type: "text"` is specified, creates a read-only text field instead of a relationship.
 *
 * @example
 * ```ts
 * defineUpdatedByField() // relationship to 'users'
 * defineUpdatedByField({ relationTo: 'authors' }) // relationship to 'authors'
 * defineUpdatedByField({ type: 'text' }) // text user identifier
 * ```
 */
export function defineUpdatedByField<
  TValidSlugs extends string = string,
  const T extends UpdatedByFieldOptions<TValidSlugs> = UpdatedByFieldOptions<TValidSlugs>,
>(
  config?: T,
): (T extends { type: "text" } ? TextField : RelationshipField) & {
  name: T extends { name: infer N extends string } ? N : "updatedBy";
  type: T extends { type: "text" } ? "text" : "relationship";
} {
  const name = (config?.name ?? "updatedBy") as any;
  if (config?.type === "text") {
    const { type: _, ...rest } = config as any;
    return {
      name,
      label: "Updated By",
      ...rest,
      type: "text",
      admin: {
        readOnly: true,
        ...rest?.admin,
      },
    } as any;
  }

  const { type: _, relationTo = "users", ...rest } = (config || {}) as any;
  return {
    name,
    label: "Updated By",
    ...rest,
    type: "relationship",
    relationTo,
    admin: {
      readOnly: true,
      ...rest?.admin,
    },
    access: {
      update: () => false,
      ...rest?.access,
    },
  } as any;
}

export interface RoleOption {
  value: string;
  label: string;
}

export interface RolesFieldOptions extends Partial<Omit<SelectField, "type" | "options">> {
  type?: "select" | "multiSelect";
  multiple?: boolean;
  hasMany?: boolean;
  roles?: readonly string[] | readonly RoleOption[];
  options?: readonly string[] | readonly RoleOption[] | SelectField["options"];
  /**
   * The role name or names authorized to update this field.
   * Defaults to `"admin"`.
   * Can be a single role (`"super-admin"`) or an array (`["owner", "super-admin"]`).
   */
  adminRole?: string | readonly string[];
}

const DEFAULT_ROLES: RoleOption[] = [
  { value: "admin", label: "Admin" },
  { value: "editor", label: "Editor" },
  { value: "viewer", label: "Viewer" },
];

/**
 * Define a `roles` authorization field on an auth or users collection.
 * Replaces manual select/multiSelect field boilerplate with built-in role options,
 * safe non-self-elevation update access control, and singular/multiple mode support.
 *
 * @example
 * ```ts
 * defineRolesField() // single select with admin, editor, viewer
 * defineRoles({ multiple: true }) // multiSelect roles array
 * defineRoles({ roles: ['super-admin', 'moderator', 'member'], adminRole: 'super-admin' })
 * defineRoles({ name: 'role' }) // singular role
 * ```
 */
export function defineRolesField<
  const T extends RolesFieldOptions = { name: "roles" },
>(
  config?: T,
): (T extends { multiple: true } | { hasMany: true } | { type: "multiSelect" }
  ? MultiSelectField
  : SelectField) & {
  name: T extends { name: infer N extends string } ? N : "roles";
  type: T extends { multiple: true } | { hasMany: true } | { type: "multiSelect" }
    ? "multiSelect"
    : "select";
} {
  const isMultiple = Boolean(config?.multiple || config?.hasMany || config?.type === "multiSelect");
  const type = isMultiple ? "multiSelect" : "select";
  const name = (config?.name ?? "roles") as any;
  const label = config?.label ?? (name === "role" ? "Role" : "Roles");

  const rawRoles = (config?.roles ?? config?.options ?? DEFAULT_ROLES) as readonly (string | RoleOption)[];
  const resolvedOptions = Array.isArray(rawRoles)
    ? rawRoles.map((r: string | RoleOption) =>
        typeof r === "string"
          ? { value: r, label: r.charAt(0).toUpperCase() + r.slice(1).replace(/[-_]/g, " ") }
          : r,
      )
    : (rawRoles as any);

  const lastOption = Array.isArray(resolvedOptions) && resolvedOptions.length > 0
    ? resolvedOptions[resolvedOptions.length - 1]
    : undefined;

  const defaultRoleValue = lastOption
    ? typeof lastOption === "string"
      ? lastOption
      : (lastOption as RoleOption).value
    : "viewer";

  const defaultValue = config?.defaultValue !== undefined
    ? config.defaultValue
    : isMultiple
      ? [defaultRoleValue]
      : defaultRoleValue;

  const adminRoles = Array.isArray(config?.adminRole)
    ? config.adminRole
    : typeof config?.adminRole === "string"
      ? [config.adminRole]
      : ["admin"];

  const defaultUpdateAccess = adminRoles
    .map((r) => `user.role == '${r}' || (user.roles != null && '${r}' in user.roles)`)
    .join(" || ");

  const { multiple: _, roles: __, adminRole: ___, ...rest } = (config || {}) as any;

  return {
    name,
    label,
    defaultValue,
    options: resolvedOptions,
    access: {
      update: defaultUpdateAccess,
      ...rest.access,
    },
    ...rest,
    type,
    ...(isMultiple ? { hasMany: true } : {}),
  } as any;
}

/**
 * Convenience alias for {@link defineRolesField}.
 */
export const defineRoles = defineRolesField;


/**
 * Group fields under a named tab in the Admin edit form. Tabs are presentational
 * only: `defineTab` returns the given fields unchanged except that each one's
 * `admin.tab` is set to `label`, and the Admin panel renders fields that share a
 * tab name together under that tab. Spread the result into a collection, global,
 * or group `fields` array, and add one `defineTab` call per tab. Fields left
 * without a tab are collected into a leading tab named after the collection.
 *
 * ```ts
 * defineCollection({
 *   slug: 'pages',
 *   fields: [
 *     ...defineTab({
 *       label: 'Content',
 *       fields: [
 *         defineTextField({ name: 'title', required: true }),
 *         defineRichTextField({ name: 'body' }),
 *       ],
 *     }),
 *     ...defineTab({
 *       label: 'SEO',
 *       fields: [defineTextField({ name: 'metaTitle' })],
 *     }),
 *   ],
 * })
 * ```
 */
export function defineTab<const T extends readonly Field[]>(args: {
  /** Tab name shown in the Admin edit form's tab bar. */
  label: string;
  /** Fields to place under this tab; each field's `admin.tab` is set to `label`. */
  fields: T;
}): T {
  return args.fields.map((field) => ({
    ...field,
    admin: { ...(field.admin ?? {}), tab: args.label },
  })) as unknown as T;
}

export * from "./types/index.js";
export * from "./runtime/index.js";
export * from "./utils/config.js";
export * from "./plugins/index.js";
export { findInviteFieldProblems } from "./utils/invite-fields.js";
export { findDuplicateSettingProblems } from "./utils/duplicate-settings.js";
export type { ServerCallOptions, ServerClient, ServerCollection, ServerGlobal } from "./server-client.js";
export { CORE_VERSION } from "./version.js";
export * from "./utils/admin-auth.js";
export * from "./utils/errors.js";
export * from "./utils/parse-where.js";
export * from "./utils/field-name.js";
export * from "./utils/parse-sort.js";
export * from "./utils/declarative-hooks.js";
export * from "./utils/component-keys.js";
export * from "./utils/jexl-helpers.js";
export * from "./utils/hooks.js";
export * from "./utils/openapi.js";
export * from "./workflows.js";
export * from "./tasks.js";
export * from "./endpoints/define.js";
export { ENDPOINT_DELIVERIES_COLLECTION } from "./endpoints/collection.js";
export * from "./detail.js";
export * from "./utils/conditions.js";
export * from "./utils/tenant.js";
export * from "./utils/multi-tenant.js";
export * from "./utils/ai-pii.js";
export * from "./utils/id.js";
export * from "./utils/index-name.js";
export * from "./utils/group-key.js";
export * from "./utils/navigation.js";
export * from "./trash.js";
export * from "./services/email-template.js";
export * from "./types/ai.js";
export { z } from "zod";
export { validateBlockFields, assertValidBlockFields, type ValidateBlockFieldsOptions } from "./utils/validate-blocks.js";
export * from "./utils/app-name.js";
export * from "./utils/url-pattern.js";
export * from "./utils/rich-text-sanitizer.js";
export * from "./utils/brand-colors.js";
export * from "./utils/brand-diagnostics.js";
export { interpolateTemplate, type InterpolateOptions, type PlaceholderContext } from "./utils/placeholders.js";

// MCP server
export { MCP_TOKENS_COLLECTION, MCP_LOGS_COLLECTION, MCP_TOKEN_PREFIX } from "./mcp/collections.js";
export { validateDocumentData, type DocumentIssue } from "./utils/validate-document.js";
export type { AuditActor } from "./services/audit.service.js";
