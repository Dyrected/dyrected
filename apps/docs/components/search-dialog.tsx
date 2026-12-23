'use client';

import DefaultSearchDialog, {
  type DefaultSearchDialogProps,
} from 'fumadocs-ui/components/dialog/search-default';

/**
 * Static search dialog. Downloads the prebuilt Orama index from `/api/search`
 * once, then answers every keystroke locally, with no per-keystroke requests.
 */
export function StaticSearchDialog(props: Omit<DefaultSearchDialogProps, 'api' | 'type'>) {
  return <DefaultSearchDialog {...props} type="static" api="/api/search" />;
}
