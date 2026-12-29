import { inject, provide, type InjectionKey } from 'vue';

export type DyPathScopeKind = 'collection' | 'global';

export interface DyPathScopeValue {
  scope?: DyPathScopeKind;
  slug?: string;
}

export interface DyPathTargetOptions {
  /** Global slug when annotating a global rendered alongside page content (e.g. header/footer). */
  global?: string;
  /** Optional collection slug for strict matching when multiple collections share a view. */
  collection?: string;
}

export interface DyPathAttrs {
  'data-dy-path': string;
  'data-dy-scope'?: DyPathScopeKind;
  'data-dy-slug'?: string;
}

/**
 * Injection key carrying the ambient base path for the block/section currently
 * being rendered, e.g. "body.2". `provideDyPath` sets it; `useDyPath` reads it.
 * Defaults to '' (document root).
 */
export const DY_PATH_KEY: InjectionKey<string> = Symbol('dyPath');
export const DY_PATH_SCOPE_KEY: InjectionKey<DyPathScopeValue> = Symbol('dyPathScope');

/**
 * provideDyPath — set the ambient base path (and optional global/collection scope)
 * for the current component's subtree. Must be called in `setup()`.
 */
export function provideDyPath(path: string, target?: DyPathTargetOptions): void {
  provide(DY_PATH_KEY, path);
  if (target?.global) {
    provide(DY_PATH_SCOPE_KEY, { scope: 'global', slug: target.global });
  } else if (target?.collection) {
    provide(DY_PATH_SCOPE_KEY, { scope: 'collection', slug: target.collection });
  }
}

/**
 * Function that creates `data-dy-path` props for any field relative to the current block.
 */
export type DyPathFn = (field?: string) => DyPathAttrs;

export function useDyPath(): DyPathFn;
export function useDyPath(options: DyPathTargetOptions): DyPathFn;
export function useDyPath(field: string): DyPathAttrs;
export function useDyPath(fieldOrOptions?: string | DyPathTargetOptions): DyPathFn | DyPathAttrs {
  const basePath = inject(DY_PATH_KEY, '');
  const ambientScope = inject(DY_PATH_SCOPE_KEY, {});
  const explicit = fieldOrOptions && typeof fieldOrOptions === 'object' ? fieldOrOptions : undefined;
  const scope: DyPathScopeKind | undefined = explicit?.global ? 'global' : explicit?.collection ? 'collection' : ambientScope.scope;
  const slug = explicit?.global ?? explicit?.collection ?? ambientScope.slug;

  const helper: DyPathFn = (subField?: string) => {
    const fullPath = subField
      ? (basePath ? `${basePath}.${subField}` : subField)
      : (basePath || '');
    return scope && slug
      ? { 'data-dy-path': fullPath, 'data-dy-scope': scope, 'data-dy-slug': slug }
      : { 'data-dy-path': fullPath };
  };

  if (typeof fieldOrOptions === 'string') {
    return helper(fieldOrOptions);
  }

  return helper;
}

/**
 * useDyPathHelper — explicit helper that reads context once in setup() and returns
 * a callable path generator function.
 */
export function useDyPathHelper(): DyPathFn {
  return useDyPath();
}
