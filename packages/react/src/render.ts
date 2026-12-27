/**
 * `@dyrected/react/render` — the pieces that only turn Dyrected content into markup.
 *
 * Import from here in React Server Components (the Next.js App Router, for
 * example) and anywhere you want a small bundle. Nothing in this entry reads
 * React state or context itself, and it does not load the admin toolkit that the
 * main `@dyrected/react` entry re-exports.
 *
 * ```tsx
 * import { DyrectedRichText, DyrectedImage, Blocks } from '@dyrected/react/render';
 * ```
 *
 * Hooks (`useLivePreview`, `useDyrected`, ...) and providers still come from
 * `@dyrected/react`, because they only work in Client Components.
 */
export * from './components/DyrectedImage';
export * from './components/DyrectedMedia';
export * from './components/DyrectedIcon';
export * from './components/DyrectedRichText';
export * from './components/Blocks';
export * from './components/DyrectedLink';
