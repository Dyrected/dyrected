import { useMediaQuery } from "./use-media-query"

/**
 * True when the primary input can hover precisely, such as a mouse or trackpad. This follows
 * the input device, not the window width: a tablet with a mouse gets hover behaviour, and a
 * narrow desktop window keeps it. Defaults to true where `matchMedia` is unavailable.
 */
export function useHoverCapable(): boolean {
  return useMediaQuery("(hover: hover) and (pointer: fine)", true)
}
