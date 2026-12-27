/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState } from "react"
import { ChevronDown, ChevronRight, Folder } from "lucide-react"
import { Badge } from "../ui/badge"
import { resolveBadgePresentation } from "../../lib/badge-colors"
import { resolveAdminIcon } from "../../lib/admin-icons"
import { cn } from "../../lib/utils"
import type { DetailSectionOptions } from "@dyrected/core"

export interface DetailSectionComponentProps {
  title: string
  options?: DetailSectionOptions
  flush?: boolean
  children: React.ReactNode
}

export function DetailSectionComponent({
  title,
  options,
  flush = false,
  children,
}: DetailSectionComponentProps) {
  const [collapsed, setCollapsed] = useState(
    Boolean(options?.collapsible && options?.collapsedByDefault),
  )

  const Icon = options?.icon ? resolveAdminIcon(options.icon, Folder) : null

  const badgePresentation = options?.badge
    ? resolveBadgePresentation({
        value: options.badge,
        badgeColors: options.badgeColor
          ? { [options.badge]: options.badgeColor, "*": options.badgeColor }
          : undefined,
        defaultVariant: "secondary",
        baseClassName: "dy-text-xs dy-font-medium",
      })
    : null

  const isRail = options?.variant === "rail"
  const isMultiColumn = Boolean(options?.columns && options.columns > 1)

  const headerContent = (
    <>
      <div className="dy-flex dy-items-center dy-gap-2.5">
        {Icon && (
          <div className="dy-p-1.5 dy-rounded-lg dy-bg-primary/10 dy-text-primary">
            <Icon className="dy-h-4 dy-w-4" />
          </div>
        )}
        <div>
          <div className="dy-flex dy-items-center dy-gap-2">
            <h3 className="dy-text-sm dy-font-semibold dy-text-foreground dy-tracking-tight">
              {title}
            </h3>
            {options?.badge && badgePresentation && (
              <Badge
                variant={badgePresentation.variant}
                className={badgePresentation.className}
                style={badgePresentation.style}
              >
                {options.badge}
              </Badge>
            )}
          </div>
          {options?.description && (
            <p className="dy-text-xs dy-text-muted-foreground dy-mt-0.5">
              {options.description}
            </p>
          )}
        </div>
      </div>

      {options?.collapsible && (
        <span className="dy-p-1 dy-rounded-md dy-text-muted-foreground">
          {collapsed ? (
            <ChevronRight className="dy-h-4 dy-w-4" />
          ) : (
            <ChevronDown className="dy-h-4 dy-w-4" />
          )}
        </span>
      )}
    </>
  )

  return (
    <div className="dy-bg-card dy-border dy-border-border/60 dy-rounded-xl dy-overflow-hidden">
      {options?.collapsible ? (
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-expanded={!collapsed}
          className={cn(
            "dy-w-full dy-text-left dy-border-b dy-border-border/40 dy-flex dy-items-center dy-justify-between hover:dy-bg-muted/30 dy-select-none",
            isRail ? "dy-px-3.5 sm:dy-px-4 dy-py-3" : "dy-px-3.5 sm:dy-px-5 dy-py-3 sm:dy-py-3.5",
          )}
        >
          {headerContent}
        </button>
      ) : (
        <div
          className={cn(
            "dy-border-b dy-border-border/40 dy-flex dy-items-center dy-justify-between",
            isRail ? "dy-px-3.5 sm:dy-px-4 dy-py-3" : "dy-px-3.5 sm:dy-px-5 dy-py-3 sm:dy-py-3.5",
          )}
        >
          {headerContent}
        </div>
      )}

      {!collapsed && (
        <div className={cn(flush ? "dy-p-0" : isRail ? "dy-px-3.5 sm:dy-px-4 dy-py-1" : "dy-px-3.5 sm:dy-px-5 dy-py-1 sm:dy-py-1.5")}>
          <div
            className={cn(
              "dy-grid dy-grid-cols-12",
              flush
                ? ""
                : isMultiColumn
                  ? "dy-gap-4 dy-py-3"
                  : "dy-divide-y dy-divide-border/40",
            )}
          >
            {children}
          </div>
        </div>
      )}
    </div>
  )
}
