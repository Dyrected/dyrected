import { useEffect, useRef, useState } from "react"
import { Monitor, Smartphone } from "lucide-react"

import { useMediaQuery } from "../../hooks/use-media-query"
import { cn } from "../../lib/utils"
import { Button } from "../ui/button"
import { useCompareSync } from "./use-compare-sync"
import { usePreviewFrame, type PreviewFrameOptions } from "./use-preview-frame"

/** The page width each choice lays the site out at, before scaling it to fit. */
const VIEWPORT_WIDTH = { desktop: 1280, phone: 390 }
/** How long a page has to answer before it is taken to have no preview support. */
const NO_REPLY_MS = 6000
export type Viewport = keyof typeof VIEWPORT_WIDTH
type Side = "live" | "draft"

/** A frame laid out at a real device width and scaled down to the room there is. */
function ScaledFrame({ viewport, children }: { viewport: Viewport; children: (style: React.CSSProperties) => React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize((previous) => (previous.width === width && previous.height === height ? previous : { width, height }))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const width = VIEWPORT_WIDTH[viewport]
  const scale = size.width ? Math.min(1, size.width / width) : 1

  return (
    <div ref={ref} className="dy-relative dy-min-h-0 dy-flex-1 dy-overflow-hidden">
      {children({
        position: "absolute",
        top: 0,
        left: Math.max(0, (size.width - width * scale) / 2),
        width,
        height: size.height ? size.height / scale : "100%",
        transform: `scale(${scale})`,
        transformOrigin: "top left",
      })}
    </div>
  )
}

function DraftFrame({
  style,
  frameRef: ref,
  onLoad,
  title,
  ...options
}: PreviewFrameOptions & {
  title: string
  style: React.CSSProperties
  frameRef: React.RefObject<HTMLIFrameElement>
  onLoad: (frame: HTMLIFrameElement) => void
}) {
  const { iframeSrc, isReady, tokenError } = usePreviewFrame(ref, options)
  // A site that never answers is showing what visitors see now, which would read as "nothing changes".
  const [silent, setSilent] = useState(false)
  const needsReply = (options.mode ?? "postMessage") === "postMessage"

  useEffect(() => {
    if (!needsReply || isReady) return
    const timer = setTimeout(() => setSilent(true), NO_REPLY_MS)
    return () => clearTimeout(timer)
  }, [needsReply, isReady, iframeSrc])
  return (
    <>
      <iframe ref={ref} src={iframeSrc} onLoad={(event) => onLoad(event.currentTarget)} title={title} className="dy-border-none dy-bg-white" style={style} />
      {needsReply && silent && !isReady && (
        <p role="alert" className="dy-absolute dy-inset-x-2 dy-top-2 dy-m-0 dy-rounded-lg dy-border dy-border-border dy-bg-card dy-p-2 dy-text-xs dy-text-destructive">
          This page isn't set up for preview, so it shows the site as it is now, without the changes.
        </p>
      )}
      {tokenError && (
        <p role="alert" className="dy-absolute dy-inset-x-2 dy-top-2 dy-m-0 dy-rounded-lg dy-bg-card dy-p-2 dy-text-xs dy-text-destructive">
          The draft preview couldn't be loaded. {tokenError}
        </p>
      )}
    </>
  )
}

/** Lays both pages out at a desktop or a phone width. */
export function ViewportToggle({ value, onChange }: { value: Viewport; onChange: (viewport: Viewport) => void }) {
  return (
    <div role="group" aria-label="Screen size" className="dy-flex dy-gap-1">
      {([["desktop", "Desktop", Monitor], ["phone", "Phone", Smartphone]] as const).map(([name, title, Icon]) => (
        <Button key={name} type="button" size="icon" className="dy-h-8 dy-w-8" variant={value === name ? "secondary" : "ghost"} aria-label={title} aria-pressed={value === name} onClick={() => onChange(name)}>
          <Icon className="dy-h-4 dy-w-4" />
        </Button>
      ))}
    </div>
  )
}

export interface PageComparisonProps {
  /** Where visitors see the published entry. */
  liveUrl: string | null
  draft: PreviewFrameOptions
  viewport: Viewport
  onViewportChange: (viewport: Viewport) => void
  /** Field paths that differ, outlined on both pages where the site annotates them. */
  changedPaths?: string[]
  /** The same changes as they are placed on the live page. */
  livePaths?: string[]
  /** What the unpublished side is called. */
  draftTitle?: string
}

/** The published page and the draft preview: side by side when there is room, else one at a time. */
export function PageComparison({ liveUrl, draft, viewport, onViewportChange, changedPaths = [], livePaths = changedPaths, draftTitle = "Your draft" }: PageComparisonProps) {
  const liveRef = useRef<HTMLIFrameElement>(null)
  const draftRef = useRef<HTMLIFrameElement>(null)
  const sync = useCompareSync(liveRef, draftRef, changedPaths, livePaths)
  const isWide = useMediaQuery("(min-width: 1024px)", true)
  const [side, setSide] = useState<Side>("draft")

  const pane = (name: Side, title: string, frame: (style: React.CSSProperties) => React.ReactNode) => (
    // Both stay loaded, so switching between them is instant and shows what moved.
    <section
      aria-label={title}
      aria-hidden={!isWide && side !== name}
      className={cn(
        "dy-flex dy-min-h-0 dy-flex-col dy-overflow-hidden dy-rounded-lg dy-border dy-border-border dy-bg-muted",
        isWide ? "dy-flex-1" : "dy-absolute dy-inset-0",
        !isWide && side !== name && "dy-invisible",
      )}
    >
      {isWide && <h3 className="dy-m-0 dy-bg-card dy-px-3 dy-py-2 dy-text-xs dy-font-semibold">{title}</h3>}
      <ScaledFrame viewport={viewport}>{frame}</ScaledFrame>
    </section>
  )

  return (
    <div className="dy-flex dy-h-full dy-flex-col dy-gap-2">
      {/* With room for both pages, the screen size buttons sit in the panel's header. */}
      {!isWide && (
        <div className="dy-flex dy-items-center dy-justify-between dy-gap-2">
          <div role="group" aria-label="Version" className="dy-flex dy-gap-1">
            {([["live", "Live now"], ["draft", draftTitle]] as const).map(([name, title]) => (
              <Button key={name} type="button" size="sm" variant={side === name ? "secondary" : "ghost"} aria-pressed={side === name} onClick={() => setSide(name)}>
                {title}
              </Button>
            ))}
          </div>
          <ViewportToggle value={viewport} onChange={onViewportChange} />
        </div>
      )}
      {sync.connected && changedPaths.length > 0 && (
        <p className="dy-m-0 dy-text-xs dy-text-muted-foreground">Changes are outlined, and the two pages scroll together.</p>
      )}

      <div className={cn("dy-relative dy-min-h-0 dy-flex-1", isWide && "dy-flex dy-gap-2")}>
        {pane("live", "Live now", (style) => liveUrl
          ? <iframe ref={liveRef} src={liveUrl} onLoad={(event) => sync.greet(event.currentTarget)} title="Live now" className="dy-border-none dy-bg-white" style={style} />
          : <p className="dy-m-0 dy-p-4 dy-text-sm">This entry has no address on the site yet.</p>)}
        {pane("draft", draftTitle, (style) => <DraftFrame {...draft} title={draftTitle} frameRef={draftRef} onLoad={sync.greet} style={style} />)}
      </div>
    </div>
  )
}
