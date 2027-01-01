import { Checkbox } from "../../components/ui/checkbox"
import { Label } from "../../components/ui/label"
import { RadioOptions } from "../../components/ui/radio-options"
import type { AccessDraft, Content } from "./content-access"

interface ContentAccessFieldProps {
  content: Content
  value: AccessDraft
  onChange: (next: AccessDraft) => void
  error?: string | null
}

export function ContentAccessField({ content, value, onChange, error }: ContentAccessFieldProps) {
  const toggle = (key: "collections" | "globals", slug: string) =>
    onChange({
      ...value,
      [key]: value[key].includes(slug) ? value[key].filter((item) => item !== slug) : [...value[key], slug],
    })
  const checkbox = (key: "collections" | "globals", item: Content["collections"][number]) => (
    <label key={`${key}-${item.slug}`} className="dy-flex dy-items-center dy-gap-3 dy-text-sm [overflow-wrap:anywhere]">
      <Checkbox checked={value[key].includes(item.slug)} onCheckedChange={() => toggle(key, item.slug)} />
      {item.label}
    </label>
  )

  return (
    <div className="dy-space-y-2">
      <Label id="content-access">What it can see</Label>
      <RadioOptions
        aria-labelledby="content-access"
        value={value.choice}
        onValueChange={(choice) => onChange({ ...value, choice: choice as AccessDraft["choice"] })}
        options={[
          { value: "all", label: "All content", description: "Including anything you add later. Sign-in collections are never shared." },
          { value: "some", label: "Only what I pick", description: "Anything you add later stays hidden until you pick it." },
        ]}
      />
      {value.choice === "some" && (
        <div
          role="group"
          aria-label="Content to share"
          className="dy-space-y-2 dy-rounded-lg dy-border dy-border-border dy-p-3"
        >
          {content.collections.map((item) => checkbox("collections", item))}
          {content.globals.map((item) => checkbox("globals", item))}
        </div>
      )}
      {error && <p role="alert" className="dy-m-0 dy-text-sm dy-text-destructive">{error}</p>}
    </div>
  )
}
