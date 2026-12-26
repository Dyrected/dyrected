import type { InviteField } from "@dyrected/sdk"

export type InviteValues = Record<string, string | boolean>

/** What to send with the password: numbers as numbers, chosen options as their own values, blanks left out. */
export function inviteData(fields: InviteField[], values: InviteValues): Record<string, unknown> {
  return Object.fromEntries(
    fields.flatMap((field) => {
      const value = values[field.name]
      if (value === undefined || value === "") return []
      if (field.type === "number") return [[field.name, Number(value)]]
      const option = field.options?.find((candidate) => String(candidate.value) === value)
      return [[field.name, option ? option.value : value]]
    }),
  )
}
