import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import type { PreviewCompareCommand } from "@dyrected/sdk"

/**
 * Keeps the live and draft pages scrolled together and tells both which values changed. A site answers only if its
 * `useLivePreview` is new enough; `connected` stays false otherwise, and each page scrolls on its own.
 */
export function useCompareSync(
  live: RefObject<HTMLIFrameElement>,
  draft: RefObject<HTMLIFrameElement>,
  changedPaths: string[],
  livePaths: string[],
) {
  const [connected, setConnected] = useState(false)
  const readyRef = useRef(new Set<Window>())
  const pathsRef = useRef({ draft: changedPaths, live: livePaths })

  // Only commands go to the frames, never content, so the live page learns nothing about the draft but field names.
  const send = (frame: Window | null | undefined, command: PreviewCompareCommand) => frame?.postMessage(command, "*")

  /** Call when a frame loads; a page that is still starting will miss it and be asked again. */
  const greet = useCallback((frame: HTMLIFrameElement) => {
    send(frame.contentWindow, { type: "dyrected-compare-start" })
  }, [])

  const highlight = useCallback((frame: Window) => {
    const side = frame === live.current?.contentWindow ? "live" : "draft"
    send(frame, { type: "dyrected-compare-highlight", paths: pathsRef.current[side] })
  }, [live])

  const pathsKey = JSON.stringify([changedPaths, livePaths])
  useEffect(() => {
    const [draftPaths, liveOnes] = JSON.parse(pathsKey) as [string[], string[]]
    pathsRef.current = { draft: draftPaths, live: liveOnes }
    for (const frame of readyRef.current) highlight(frame)
  }, [pathsKey, highlight])

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const frames = [live.current?.contentWindow, draft.current?.contentWindow]
      const from = frames.find((frame) => frame && frame === event.source)
      if (!from) return
      // The page's own hook has just started: introduce ourselves.
      if (event.data?.type === "dyrected-live-preview-ready") send(from, { type: "dyrected-compare-start" })
      if (event.data?.type === "dyrected-compare-ready") {
        readyRef.current.add(from)
        setConnected(true)
        highlight(from)
      }
      if (event.data?.type === "dyrected-compare-scroll") {
        const other = frames.find((frame) => frame !== from)
        send(other, { type: "dyrected-compare-scroll-to", ratio: Number(event.data.ratio) || 0 })
      }
    }
    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [live, draft, highlight])

  return { connected, greet }
}
