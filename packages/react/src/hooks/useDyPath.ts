"use client";

import { createContext, useContext, useCallback } from 'react';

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

/**
 * Ambient base path for the block/section currently being rendered, e.g.
 * "body.2". `<DyPathProvider>` sets it; `useDyPath` reads it. Empty at the
 * document root.
 */
export const DyPathContext = createContext<string>('');

/**
 * Ambient preview scope (`collection` or `global` + slug) set by `<DyPathProvider>`
 * so clicking a header/footer element focuses the global field rather than a page field.
 */
export const DyPathScopeContext = createContext<DyPathScopeValue>({});

export interface DyPathAttrs {
  'data-dy-path': string;
  'data-dy-scope'?: DyPathScopeKind;
  'data-dy-slug'?: string;
}

export type DyPathFn = (field?: string) => DyPathAttrs;

/**
 * useDyPath — returns spreadable props that annotate an element with its
 * document value path, so the Dyrected live-preview editor can map a click in
 * the preview back to the exact field.
 *
 * Existing calls (`useDyPath()` and `useDyPath('heading')`) are unchanged and
 * emit `{ 'data-dy-path': ... }`. Passing `{ global: 'site-navigation' }`
 * scopes the emitted attributes to that global so header/footer elements never
 * collide with page fields.
 */
export function useDyPath(): DyPathFn;
export function useDyPath(options: DyPathTargetOptions): DyPathFn;
export function useDyPath(field: string): DyPathAttrs;
export function useDyPath(fieldOrOptions?: string | DyPathTargetOptions): DyPathFn | DyPathAttrs {
  const basePath = useContext(DyPathContext);
  const ambientScope = useContext(DyPathScopeContext);

  const explicitOptions = fieldOrOptions && typeof fieldOrOptions === 'object' ? fieldOrOptions : undefined;
  const scope: DyPathScopeKind | undefined = explicitOptions?.global
    ? 'global'
    : explicitOptions?.collection
      ? 'collection'
      : ambientScope.scope;
  const slug: string | undefined = explicitOptions?.global ?? explicitOptions?.collection ?? ambientScope.slug;

  const helper: DyPathFn = useCallback(
    (targetField?: string) => {
      const path = targetField ? (basePath ? `${basePath}.${targetField}` : targetField) : basePath;
      if (scope && slug) {
        return { 'data-dy-path': path, 'data-dy-scope': scope, 'data-dy-slug': slug };
      }
      return { 'data-dy-path': path };
    },
    [basePath, scope, slug]
  );

  if (typeof fieldOrOptions === 'string') {
    return helper(fieldOrOptions);
  }

  return helper;
}

/**
 * useDyPathHelper — safely reads DyPathContext ONCE at component top-level
 * and returns a pure function `(field?: string) => DyPathAttrs` that can be
 * called anywhere in JSX, loops, or conditionals without violating React's
 * Rules of Hooks.
 */
export function useDyPathHelper(): DyPathFn {
  return useDyPath();
}
