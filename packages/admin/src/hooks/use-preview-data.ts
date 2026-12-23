import { useEffect, useRef, useState } from 'react';
import { useDyrected } from '../providers/dyrected-context';

/** How long the draft must be still before the server is asked to fill it. */
const RESOLVE_DELAY_MS = 300;

/**
 * The draft as live preview should show it, with global placeholders such as
 * `{{ pricing.pro }}` filled in by the server.
 *
 * A draft without placeholders is returned as it is, at once. One with
 * placeholders is `undefined` until the server answers, so the preview keeps its
 * last content instead of flashing the braces. If the request fails, the draft
 * is returned unfilled so the preview keeps following the editor.
 */
export function usePreviewData<T>(draft: T, collectionSlug?: string): T | undefined {
  const { client } = useDyrected();
  // A stable proxy for the draft, which may be a new object on every render.
  const key = JSON.stringify(draft) ?? '';
  const needsFilling = Boolean(client && collectionSlug && key.includes('{{'));
  const [filled, setFilled] = useState<{ key: string; data: T } | null>(null);
  const draftRef = useRef(draft);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    if (!needsFilling || !client || !collectionSlug) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      let data = draftRef.current;
      try {
        data = (await client.interpolatePreview({ collectionSlug, data })).data;
      } catch (error) {
        console.warn('[dyrected] Could not fill placeholders for live preview.', error);
      }
      if (!cancelled) setFilled({ key, data });
    }, RESOLVE_DELAY_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [needsFilling, key, client, collectionSlug]);

  if (!needsFilling) return draft;
  return filled?.key === key ? filled.data : undefined;
}
