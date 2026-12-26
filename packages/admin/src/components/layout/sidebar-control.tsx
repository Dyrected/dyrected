import { createContext, useContext, useEffect } from "react"

export interface SidebarControlValue {
  /** Whether the desktop nav sidebar is currently collapsed. */
  collapsed: boolean
  /** Set the collapsed state imperatively (e.g. auto-collapse for live preview). */
  setCollapsed: (collapsed: boolean) => void
  /** Opens the navigation on phones. Absent when the host app owns the menu button. */
  openMobileMenu?: () => void
  /** Set while a page shows its own header, so the shell drops the phone top bar. */
  setPageHasHeader?: (hasHeader: boolean) => void
}

const SidebarControlContext = createContext<SidebarControlValue | null>(null)

export const SidebarControlProvider = SidebarControlContext.Provider

/**
 * Access the admin shell's sidebar collapse control. Returns null when rendered
 * outside the shell (e.g. embedded previews, tests), so callers should guard.
 */
export function useSidebarControl(): SidebarControlValue | null {
  return useContext(SidebarControlContext)
}

/** Render inside a page's own header. The page must then offer the menu button itself. */
export function ClaimsPageHeader() {
  const setPageHasHeader = useSidebarControl()?.setPageHasHeader

  useEffect(() => {
    if (!setPageHasHeader) return
    setPageHasHeader(true)
    return () => setPageHasHeader(false)
  }, [setPageHasHeader])

  return null
}
