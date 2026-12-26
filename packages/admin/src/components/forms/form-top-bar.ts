/**
 * The slim bar pinned under the edit header: tabs, or the breadcrumb inside a
 * block. Give the element `data-form-top-bar` too, so the page holding the form
 * can drop its own top padding: a sticky bar stops short of that padding.
 */
export const FORM_TOP_BAR_CLASS =
  "dy-sticky dy-top-[var(--dy-topbar-height,0px)] dy-z-20 dy-border-b dy-border-border dy-bg-page"
