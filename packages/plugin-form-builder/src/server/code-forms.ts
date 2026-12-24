import { formProblems } from "../shared/validate.js";
import type { FormField } from "../shared/types.js";

/**
 * A form declared in your config. It is created once, matched by `slug`, and then belongs to your editors:
 * a later deploy never overwrites their changes, and a form they delete stays deleted.
 */
export interface CodeForm {
  /**
   * The form's permanent id: lowercase letters, numbers and hyphens, such as `contact-us`. Render it with
   * `<FormBlock form="contact-us" />`, or set it as the value of a page's Form block.
   * Changing it creates a second form and leaves the first one as it is.
   */
  slug: string;
  /** What your team sees in the admin, such as "Contact us". */
  name: string;
  /** Shown above the fields. */
  description?: string;
  /** The questions, in the order visitors see them. At least one, at most 60. */
  fields: FormField[];
  /** The button's text. Default "Send". */
  submitLabel?: string;
  /** Shown after a successful submit. */
  successMessage?: string;
  /** A page to open after a successful submit, instead of the message. */
  redirectUrl?: string;
  /** Ask visitors to pass the captcha. Only used when the plugin has a captcha provider. Default `true`. */
  captcha?: boolean;
  /** Set `false` to create the form closed to new answers. Default `true`. */
  enabled?: boolean;
}

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SLUG_PROBLEM = "The form's slug must use lowercase letters, numbers and hyphens, for example contact-us.";
export const REDIRECT_PROBLEM = "The redirect address must start with https://, http://, or a single / for a page on your own site.";
export const isSafeRedirect = (value: string) => /^(https?:\/\/|\/(?!\/))/.test(value);

/** The documents to seed for the forms in code. Throws on a mistake, so the app does not start with a broken form. */
export function codeFormRows(forms: readonly CodeForm[]): Array<CodeForm & { id: string }> {
  const seen = new Set<string>();
  return forms.map((form, index) => {
    const problems = [
      ...(!SLUG_PATTERN.test(form.slug ?? "") ? [SLUG_PROBLEM] : []),
      ...(seen.has(form.slug) ? [`Another form already has the slug "${form.slug}".`] : []),
      ...(!form.name?.trim() ? ["Give the form a name."] : []),
      ...formProblems(form.fields),
      ...(form.redirectUrl && !isSafeRedirect(form.redirectUrl) ? [REDIRECT_PROBLEM] : []),
    ];
    if (problems.length > 0) {
      throw new Error(`[form-builder] forms[${index}]${form.slug ? ` ("${form.slug}")` : ""}: ${problems.join(" ")}`);
    }
    seen.add(form.slug);
    // The id is the slug, so a page can point at the form before it exists.
    return { ...form, id: form.slug };
  });
}
