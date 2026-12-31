/** The quick required-field and basic-type check the in-admin assistant runs on a proposal. */
export function validatePayloadAgainstFields(
  fields: Array<{ name: string; type: string; required?: boolean }>,
  data: Record<string, unknown>,
  isPartial = false
): { valid: boolean; error?: string } {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Payload must be a non-null object.' };
  }

  for (const field of fields) {
    const val = data[field.name];

    // Check required
    if (!isPartial && field.required && (val === undefined || val === null || val === '')) {
      return { valid: false, error: `Required field "${field.name}" is missing or empty.` };
    }

    // Type sanity check if present
    if (val !== undefined && val !== null) {
      if (field.type === 'number' && typeof val !== 'number') {
        const num = Number(val);
        if (isNaN(num)) {
          return { valid: false, error: `Field "${field.name}" expects a numeric value, received "${val}".` };
        }
      } else if (field.type === 'checkbox' && typeof val !== 'boolean') {
        if (val !== 'true' && val !== 'false') {
          return { valid: false, error: `Field "${field.name}" expects a boolean value.` };
        }
      }
    }
  }

  return { valid: true };
}
