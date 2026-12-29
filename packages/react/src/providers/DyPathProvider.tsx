"use client";

import { useMemo, type ReactNode } from 'react';
import { DyPathContext, DyPathScopeContext, type DyPathScopeKind } from '../hooks/useDyPath';

export interface DyPathProviderProps {
  path?: string;
  scope?: DyPathScopeKind;
  slug?: string;
  /** Shorthand for `scope="global" slug={global}`. */
  global?: string;
  /** Shorthand for `scope="collection" slug={collection}`. */
  collection?: string;
  children: ReactNode;
}

/**
 * DyPathProvider — scopes the ambient base path (and optional global/collection
 * preview scope) for a subtree so `useDyPath(field)` inside it resolves to
 * `${path}.${field}` with matching `data-dy-scope` / `data-dy-slug` attributes.
 */
export function DyPathProvider({
  path = '',
  scope,
  slug,
  global: globalSlug,
  collection,
  children,
}: DyPathProviderProps) {
  const resolvedScope: DyPathScopeKind | undefined = globalSlug ? 'global' : collection ? 'collection' : scope;
  const resolvedSlug = globalSlug ?? collection ?? slug;
  const scopeValue = useMemo(
    () => (resolvedScope && resolvedSlug ? { scope: resolvedScope, slug: resolvedSlug } : {}),
    [resolvedScope, resolvedSlug],
  );

  return (
    <DyPathScopeContext.Provider value={scopeValue}>
      <DyPathContext.Provider value={path}>{children}</DyPathContext.Provider>
    </DyPathScopeContext.Provider>
  );
}
