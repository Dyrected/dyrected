import React from 'react';
import { linkAttributes, type DyrectedLinkValue } from '@dyrected/sdk';

export interface DyrectedLinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  /** The value of a `url` field: the stored link, or a plain address. */
  value: DyrectedLinkValue;
}

/**
 * Renders a Dyrected `url` field as a link. The text is `children`, or the label the editor wrote, or the
 * address. "Open in new tab" and "nofollow" are applied. Renders nothing when there is no address.
 *
 * ```tsx
 * <DyrectedLink value={page.cta} className="button" />
 * ```
 */
export function DyrectedLink({ value, children, target, rel, ...props }: DyrectedLinkProps) {
  const link = linkAttributes(value);
  if (!link) return null;
  return (
    <a {...props} href={link.href} target={target ?? link.target} rel={rel ?? link.rel}>
      {children ?? link.label}
    </a>
  );
}
