/**
 * The preview page's half of **Compare to live**: the Admin frames the published page beside the draft, keeps the two
 * scrolled together and outlines what changed. `useLivePreview` wires this up; there is nothing to call yourself.
 */

/** Messages the Admin sends to a framed page. */
export type PreviewCompareCommand =
  | { type: "dyrected-compare-start" }
  | { type: "dyrected-compare-scroll-to"; ratio: number }
  | { type: "dyrected-compare-highlight"; paths: string[] };

/** Messages a framed page sends back. */
export type PreviewCompareReply =
  | { type: "dyrected-compare-ready" }
  | { type: "dyrected-compare-scroll"; ratio: number };

export interface PreviewCompare {
  handle(message: unknown): void;
  dispose(): void;
}

const OUTLINE = "3px solid rgba(245, 158, 11, 0.9)";

/**
 * The element for a changed value: the one annotated with its path, or with the nearest path above it, so a changed
 * `sections.0.heading` still marks the section when only the section carries a `data-dy-path`.
 */
function findElements(path: string): HTMLElement[] {
  const parts = path.split(".");
  while (parts.length) {
    const found = document.querySelectorAll<HTMLElement>(`[data-dy-path="${parts.join(".").replace(/["\\]/g, "\\$&")}"]`);
    if (found.length) return Array.from(found);
    parts.pop();
  }
  return [];
}

export function createPreviewCompare(reply: (message: PreviewCompareReply) => void): PreviewCompare {
  let paths: string[] = [];
  let marked: Array<{ element: HTMLElement; outline: string; offset: string }> = [];
  let observer: MutationObserver | null = null;
  let listening = false;
  /** Where the Admin last put the page, so that scroll isn't reported back to it. */
  let placed: number | null = null;

  const scrollable = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

  const onScroll = () => {
    if (placed !== null && Math.abs(window.scrollY - placed) < 2) return;
    placed = null;
    const room = scrollable();
    reply({ type: "dyrected-compare-scroll", ratio: room ? window.scrollY / room : 0 });
  };

  const unmark = () => {
    for (const { element, outline, offset } of marked) {
      element.style.outline = outline;
      element.style.outlineOffset = offset;
    }
    marked = [];
  };

  const mark = () => {
    unmark();
    for (const element of new Set(paths.flatMap(findElements))) {
      marked.push({ element, outline: element.style.outline, offset: element.style.outlineOffset });
      element.style.outline = OUTLINE;
      element.style.outlineOffset = "2px";
    }
  };

  return {
    handle(message) {
      const command = message as PreviewCompareCommand | undefined;
      if (command?.type === "dyrected-compare-start") {
        if (!listening) window.addEventListener("scroll", onScroll, { passive: true });
        listening = true;
        reply({ type: "dyrected-compare-ready" });
      } else if (command?.type === "dyrected-compare-scroll-to") {
        placed = Math.round(command.ratio * scrollable());
        // "instant" overrides a site's smooth scrolling, whose in-between positions would be sent back.
        window.scrollTo({ top: placed, left: window.scrollX, behavior: "instant" });
      } else if (command?.type === "dyrected-compare-highlight") {
        paths = command.paths.filter((path) => typeof path === "string");
        mark();
        // The page draws again when the draft arrives, so new elements need marking too.
        if (!observer && typeof MutationObserver !== "undefined") {
          observer = new MutationObserver(mark);
          observer.observe(document.body, { childList: true, subtree: true });
        }
      }
    },
    dispose() {
      window.removeEventListener("scroll", onScroll);
      listening = false;
      observer?.disconnect();
      observer = null;
      unmark();
    },
  };
}
