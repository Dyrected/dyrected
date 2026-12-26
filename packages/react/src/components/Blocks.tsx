import type { ComponentType } from 'react';
import { DyPathProvider } from '../providers/DyPathProvider';

declare const process: { env: { NODE_ENV?: string } };

const reportedTypes = new Set<string>();

/** Says once, while developing, that a block on the page is not being shown. */
function reportMissing(blockType: string) {
  try {
    if (process.env.NODE_ENV === 'production') return;
  } catch {
    // No `process` to ask, as in an unbundled browser build: treat it as development.
  }
  if (reportedTypes.has(blockType)) return;
  reportedTypes.add(blockType);
  console.warn(
    `[dyrected] No component for the block type "${blockType}", so it is not shown. ` +
      `Add "${blockType}" to the \`components\` you pass to Blocks.`,
  );
}

export interface BlocksItem {
  /** Discriminator selecting which component renders this item. */
  blockType: string;
  /**
   * Selected presentation variant, when the block defines `variants` in its
   * schema. Passed straight through to the component so it can switch layout.
   */
  variant?: string;
  /** Optional stable id; used as the React key when present. */
  id?: string;
  [key: string]: unknown;
}

export interface BlocksProps {
  /** The array of block items (e.g. a page's `body`). */
  items: BlocksItem[];
  /** Map of `blockType` → component. Unknown types are skipped. */
  components: Record<string, ComponentType<any>>;
  /** RHF-style base path of this array on the document. Defaults to "body". */
  path?: string;
}

/**
 * Blocks — renders an array of block items by `blockType`, wrapping each in a
 * `<DyPathProvider>` scoped to its `${path}.${index}` so child components can
 * call `useDyPath('field')` without ever writing an index or full path.
 *
 * @example
 *   <Blocks items={data.body} components={{ hero: HeroBlock, cta: CtaBlock }} />
 */
export function Blocks({ items, components, path = 'body' }: BlocksProps) {
  return (
    <>
      {items.map((item, i) => {
        const Comp = components[item.blockType];
        if (!Comp) {
          reportMissing(item.blockType);
          return null;
        }
        return (
          <DyPathProvider key={item.id ?? i} path={`${path}.${i}`}>
            <Comp {...item} />
          </DyPathProvider>
        );
      })}
    </>
  );
}
