"use client";

import { useState, useEffect } from 'react';
import { createPreviewCompare, resolveLivePreviewOrigin } from '@dyrected/sdk';
import { registerEditTarget } from '@dyrected/sdk/edit-bar';

export interface LivePreviewOptions<T> {
  /**
   * The initial data to show before any postMessage arrives.
   * Typically the server-fetched document passed from initial props.
   */
  initialData: T;
  /**
   * The URL (or origin) of the Dyrected Admin UI that will send preview messages.
   * A full URL such as `https://admin.example.com/admin` is reduced to its origin.
   *
   * When omitted, the page trusts the origin of the window that framed it,
   * read from the browser. Set this in production so the page never has to guess.
   * Pass `'*'` only if you really want to accept messages from any origin.
   */
  serverURL?: string;
  /**
   * Global slug when previewing a global (e.g. header/footer navigation) alongside
   * page content. When set, this hook only responds to updates and clicks targeting
   * that global.
   */
  global?: string;
  /**
   * Optional collection slug for strict matching when multiple collections share a view.
   * Unscoped collection pages keep working without setting this.
   */
  collection?: string;
}

function matchesTarget(
  message: { scope?: string; slug?: string } | undefined,
  scope: 'collection' | 'global' | undefined,
  slug: string | undefined,
): boolean {
  const msgScope = message?.scope;
  const msgSlug = message?.slug;
  if (scope === 'global') {
    return msgScope === 'global' && msgSlug === slug;
  }
  if (msgScope === 'global') {
    return false;
  }
  if (scope === 'collection' && slug && msgSlug) {
    return msgSlug === slug;
  }
  return true;
}

function findClickable(
  target: HTMLElement | null,
  scope: 'collection' | 'global' | undefined,
  slug: string | undefined,
): HTMLElement | null {
  const el = target?.closest<HTMLElement>('[data-dy-path]') || null;
  if (!el) return null;
  const scopeEl = el.closest<HTMLElement>('[data-dy-scope]');
  const elScope = scopeEl?.getAttribute('data-dy-scope') ?? null;
  const elSlug = scopeEl?.getAttribute('data-dy-slug') ?? el.getAttribute('data-dy-slug');
  if (scope === 'global') {
    return elScope === 'global' && elSlug === slug ? el : null;
  }
  // Never let a collection preview claim a click on a global element (e.g. header/footer).
  if (elScope === 'global') return null;
  if (scope === 'collection' && slug && elSlug && elSlug !== slug) return null;
  return el;
}

/**
 * useLivePreview — React hook for Dyrected live preview (postMessage mode).
 *
 * The Admin UI sends postMessage events with draft document data when the
 * editor changes. This hook listens for those messages and reactively
 * updates `data` so the preview page re-renders in real time.
 */
export function useLivePreview<T = any>(
  options: LivePreviewOptions<T>
): { data: T; isLive: boolean } {
  const [data, setData] = useState<T>(options.initialData);
  const [isLive, setIsLive] = useState(false);
  const scope: 'collection' | 'global' | undefined = options.global
    ? 'global'
    : options.collection
      ? 'collection'
      : undefined;
  const slug = options.global ?? options.collection;

  useEffect(() => {
    const { origin: allowedOrigin, parentOnly } = resolveLivePreviewOrigin(options.serverURL, {
      ancestorOrigins: window.location.ancestorOrigins,
      referrer: document.referrer,
    });
    const scopeMeta = scope && slug ? { scope, slug } : {};
    let editModeActive = false;
    const compare = createPreviewCompare((message) => window.parent.postMessage(message, allowedOrigin));
    let hoveredElement: HTMLElement | null = null;

    // Handle clicks on any matching element with data-dy-path
    const handleClick = (e: MouseEvent) => {
      if (!editModeActive) return;
      const clickable = findClickable(e.target as HTMLElement | null, scope, slug);
      if (clickable) {
        e.preventDefault();
        e.stopPropagation();
        const path = clickable.getAttribute('data-dy-path') || '';
        window.parent.postMessage({ type: 'dyrected-element-clicked', path, ...scopeMeta }, allowedOrigin);
      }
    };

    // Track mouse moves to dynamically highlight hovered matching data-dy-path elements
    const handleMouseMove = (e: MouseEvent) => {
      if (!editModeActive) return;
      const clickable = findClickable(e.target as HTMLElement | null, scope, slug);
      if (clickable !== hoveredElement) {
        if (hoveredElement) {
          hoveredElement.style.outline = '';
          hoveredElement.style.outlineOffset = '';
          hoveredElement.style.cursor = '';
        }
        if (clickable) {
          clickable.style.outline = '2px solid rgba(99,102,241,0.7)';
          clickable.style.outlineOffset = '2px';
          clickable.style.cursor = 'pointer';
        }
        hoveredElement = clickable;
      }
    };

    function handleMessage(event: MessageEvent) {
      // Only the framing Admin may drive the preview. When its origin is not
      // known, still refuse every window except the direct parent.
      if (allowedOrigin !== '*' && event.origin !== allowedOrigin) return;
      if (parentOnly && event.source !== window.parent) return;

      const message = event.data || {};
      const { type, data: payload } = message;
      if (scope !== 'global') {
        compare.handle(message);
      }

      if (type === 'dyrected-live-preview' && matchesTarget(message, scope, slug)) {
        setData(payload as T);
        setIsLive(true);
      }

      if (type === 'dyrected-live-preview-ready' && matchesTarget(message, scope, slug)) {
        // Admin UI is asking the preview pane if it is ready
        window.parent.postMessage({ type: 'dyrected-live-preview-ack', ...scopeMeta }, allowedOrigin);
      }

      if (type === 'dyrected-enter-edit-mode' && matchesTarget(message, scope, slug)) {
        editModeActive = true;
        document.addEventListener('click', handleClick, true);
        document.addEventListener('mousemove', handleMouseMove, true);
      }

      if (type === 'dyrected-exit-edit-mode' && matchesTarget(message, scope, slug)) {
        editModeActive = false;
        document.removeEventListener('click', handleClick, true);
        document.removeEventListener('mousemove', handleMouseMove, true);
        if (hoveredElement) {
          hoveredElement.style.outline = '';
          hoveredElement.style.outlineOffset = '';
          hoveredElement.style.cursor = '';
          hoveredElement = null;
        }
      }
    }

    window.addEventListener('message', handleMessage);

    // Signal the Admin UI that we're ready to receive preview data
    window.parent.postMessage({ type: 'dyrected-live-preview-ready', ...scopeMeta }, allowedOrigin);

    return () => {
      window.removeEventListener('message', handleMessage);
      compare.dispose();
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('mousemove', handleMouseMove, true);
      if (hoveredElement) {
        hoveredElement.style.outline = '';
        hoveredElement.style.outlineOffset = '';
        hoveredElement.style.cursor = '';
      }
    };
  }, [options.serverURL, scope, slug]);

  // Tell the "Edit this page" button what this page shows.
  const targetId = (options.initialData as { id?: string | number } | null | undefined)?.id;
  useEffect(() => {
    if (options.global) return registerEditTarget({ global: options.global });
    return registerEditTarget({ collection: options.collection, id: targetId });
  }, [options.global, options.collection, targetId]);

  // Update data if initialData changes externally (e.g. server-side re-fetch)
  useEffect(() => {
    if (!isLive) {
      setData(options.initialData);
    }
  }, [options.initialData, isLive]);

  return {
    /** Updated document data from the Admin UI editor. */
    data,
    /** True once the first postMessage from the Admin has been received. */
    isLive,
  };
}

