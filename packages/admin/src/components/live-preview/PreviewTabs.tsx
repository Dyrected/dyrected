import { Button } from "../ui/button"

/** Switches between the form and the preview where the screen is too narrow to show both. */
export function PreviewTabs({ preview, onChange }: { preview: boolean; onChange: (preview: boolean) => void }) {
  return (
    <div className="dy-flex dy-shrink-0 dy-gap-1 dy-border-b dy-border-border/50 dy-bg-background dy-px-3 dy-py-2">
      <Button type="button" variant={!preview ? "default" : "ghost"} size="sm" aria-pressed={!preview} onClick={() => onChange(false)}>
        Edit
      </Button>
      <Button type="button" variant={preview ? "default" : "ghost"} size="sm" aria-pressed={preview} onClick={() => onChange(true)}>
        Preview
      </Button>
    </div>
  )
}
