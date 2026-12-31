"use client";

import { useEffect } from 'react';
import { mountEditBar, registerEditTarget, type EditBarOptions, type EditTarget } from '@dyrected/sdk/edit-bar';

export type DyrectedEditBarProps = EditBarOptions;
export type DyrectedEditTargetProps = EditTarget;

/**
 * The "Edit this page" button for signed-in editors. Add it once, in your root layout.
 * Visitors see nothing. It needs `admin.editBar.enabled` in your Dyrected config.
 *
 * @example
 * <DyrectedEditBar adminUrl="/admin" />
 */
export function DyrectedEditBar({
  adminUrl,
  projectId,
  label,
  position,
  fallbackUrl,
  hintRoute,
  cookieMaxAgeSeconds,
}: DyrectedEditBarProps) {
  useEffect(
    () => mountEditBar({ adminUrl, projectId, label, position, fallbackUrl, hintRoute, cookieMaxAgeSeconds }),
    [adminUrl, projectId, label, position, fallbackUrl, hintRoute, cookieMaxAgeSeconds],
  );
  return null;
}

/**
 * Tells the edit button what this page shows. Safe to render from a Server Component.
 *
 * @example
 * <DyrectedEditTarget collection="pages" id={page.id} />
 * <DyrectedEditTarget global="header" />
 */
export function DyrectedEditTarget({ collection, id, global, label, shared }: DyrectedEditTargetProps) {
  useEffect(() => registerEditTarget({ collection, id, global, label, shared }), [collection, id, global, label, shared]);
  return null;
}
