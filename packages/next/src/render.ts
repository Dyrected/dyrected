/**
 * `@dyrected/next/render` — the Next.js pieces that only turn Dyrected content into markup.
 *
 * Import from here in Server Components. Unlike the main `@dyrected/next` entry, it
 * pulls in no hooks, no providers, and none of the server handler, so it stays small
 * and is safe in the App Router.
 *
 * ```tsx
 * import { DyrectedImage, DyrectedRichText, Blocks } from '@dyrected/next/render';
 * ```
 *
 * `DyrectedImage` and `DyrectedMedia` here use `next/image`. The icon, rich-text and
 * blocks components come from `@dyrected/react/render`.
 */
export * from "./components/DyrectedMedia.js";
export * from "./components/DyrectedImage.js";
export { DyrectedIcon, DyrectedRichText, DyrectedLink, Blocks } from "@dyrected/react/render";
export type { DyrectedIconProps, DyrectedRichTextProps, DyrectedLinkProps, BlocksProps, BlocksItem } from "@dyrected/react/render";
