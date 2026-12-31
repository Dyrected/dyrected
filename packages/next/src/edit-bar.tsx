"use client";

import { DyrectedEditBar as ReactEditBar, type DyrectedEditBarProps } from "@dyrected/react/edit-bar";

export { DyrectedEditTarget } from "@dyrected/react/edit-bar";
export type { DyrectedEditBarProps, DyrectedEditTargetProps } from "@dyrected/react/edit-bar";

/**
 * The "Edit this page" button for signed-in editors. Add it once, in your root layout.
 * `adminUrl` and `projectId` default to your `NEXT_PUBLIC_DYRECTED_*` variables.
 *
 * @example
 * <DyrectedEditBar hintRoute="/api/dyrected-edit-hint" />
 */
export function DyrectedEditBar(props: DyrectedEditBarProps) {
  return (
    <ReactEditBar
      {...props}
      adminUrl={props.adminUrl || process.env.NEXT_PUBLIC_DYRECTED_ADMIN_URL || "/admin"}
      projectId={
        props.projectId || process.env.NEXT_PUBLIC_DYRECTED_PROJECT_ID || process.env.NEXT_PUBLIC_DYRECTED_SITE_ID
      }
    />
  );
}
