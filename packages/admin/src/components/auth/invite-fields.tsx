import type { InviteField } from "@dyrected/sdk"
import { Checkbox } from "../ui/checkbox"
import { Input } from "../ui/input"
import { Label } from "../ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select"
import { Textarea } from "../ui/textarea"
import type { InviteValues } from "../../lib/invite-data"

/** The details an invitee fills in beside their password, from the collection's `auth.inviteFields`. */
export function InviteFields({
  fields,
  values,
  onChange,
}: {
  fields: InviteField[]
  values: InviteValues
  onChange: (name: string, value: string | boolean) => void
}) {
  return fields.map((field) => {
    const id = `invite-field-${field.name}`
    const text = String(values[field.name] ?? "")
    const label = `${field.label}${field.required ? "" : " (optional)"}`

    if (field.type === "boolean") {
      return (
        <div key={field.name} className="dy-flex dy-items-center dy-gap-2">
          <Checkbox id={id} checked={values[field.name] === true} onCheckedChange={(checked) => onChange(field.name, checked === true)} />
          <Label htmlFor={id}>{label}</Label>
        </div>
      )
    }

    return (
      <div key={field.name} className="dy-space-y-2">
        <Label htmlFor={id}>{label}</Label>
        {field.options ? (
          <Select value={text} onValueChange={(value) => onChange(field.name, value)} required={field.required}>
            <SelectTrigger id={id}>
              <SelectValue placeholder="Choose one" />
            </SelectTrigger>
            <SelectContent>
              {field.options.map((option) => (
                <SelectItem key={String(option.value)} value={String(option.value)}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : field.type === "textarea" ? (
          <Textarea id={id} value={text} onChange={(event) => onChange(field.name, event.target.value)} required={field.required} />
        ) : (
          <Input
            id={id}
            type={field.type}
            value={text}
            onChange={(event) => onChange(field.name, event.target.value)}
            required={field.required}
            className="dy-bg-transparent"
          />
        )}
      </div>
    )
  })
}
