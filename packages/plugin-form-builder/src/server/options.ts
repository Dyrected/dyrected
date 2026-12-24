import type { CodeForm } from "./code-forms.js";
import type { BlockAttachTarget, ServerClient } from "@dyrected/core";
import type { CaptchaProvider } from "./captcha.js";
import type { FormField } from "../shared/types.js";

/** What `onSubmit` is told about a stored submission. */
export interface SubmissionEvent {
  form: { id: string; slug: string; name: string; fields: FormField[] };
  submission: {
    id: string;
    /** The cleaned answers, by field name. A `file` answer is a list of media ids. */
    values: Record<string, unknown>;
  };
  /**
   * The Server API, acting as this plugin's submit endpoint. Access rules apply, so a collection must allow
   * `user.service == 'form-builder/submit'` before you can write to it from here.
   */
  server: ServerClient;
  logger: { info(message: string, meta?: unknown): void; warn(message: string, meta?: unknown): void; error(message: string, meta?: unknown): void };
}

export interface RateLimitOptions {
  /** How many submissions one visitor may send to one form in the window. Default 5. */
  max?: number;
  /** The window, in seconds. Default 600 (ten minutes). */
  windowSeconds?: number;
}

/** What an app can give the form builder. */
export interface FormBuilderOptions {
  /**
   * Forms to create for you. Each one is created once, the first time it is asked for, and editors can change,
   * duplicate or delete it afterwards. Needs `@dyrected/core` 2.36 or later.
   *
   * @example
   * forms: [{ slug: "contact-us", name: "Contact us", fields: [{ name: "email", label: "Email", type: "email" }] }]
   */
  forms?: readonly CodeForm[];
  /**
   * The name of the secret the website's server and Dyrected share. The website's server signs every submission with it,
   * so only your own site can send one. Default `"FORM_BUILDER_SECRET"`. Give it the same value in both places.
   */
  secretName?: string;
  /**
   * The spam check forms can ask for. Use `turnstile()`, `recaptcha()`, `hcaptcha()` or `customCaptcha()`. Each form
   * has its own switch, so you can leave a short newsletter form without one.
   */
  captcha?: CaptchaProvider;
  /**
   * How often one visitor may submit one form. Set `false` to switch it off, for example when a gateway in front of
   * your site already does this. Default 5 every ten minutes.
   */
  rateLimit?: RateLimitOptions | false;
  /**
   * Runs after a submission is stored. Use it to start your own work: create a project, add a contact, call another
   * service. A failure here is logged and never shown to the visitor, because their answers are already saved.
   *
   * To email or message your team, you do not need this: add a rule to the notifications plugin that watches
   * `form-builder_submissions`.
   */
  onSubmit?: (event: SubmissionEvent) => void | Promise<void>;
  /**
   * The upload collection files from forms are stored in. Default `"media"`. It must let the form builder create files:
   * add `user.service == 'form-builder/submit'` to its `access.create`, and to `access.delete` so a failed submission
   * can take its files back out. See the guide for the exact rule.
   */
  uploads?: string;
  /**
   * Where the reusable `form-builder_form` block is attached so editors can drop forms into page builders.
   * - Default (`true`): attaches to every `type: "blocks"` field across your non-plugin collections and globals.
   * - `false`: registers the block in `config.blocks` without attaching it anywhere.
   * - Target list (e.g. `["pages"]` or `[{ collection: "pages", field: "layout" }]`): attaches only to those targets.
   */
  blocks?: boolean | readonly BlockAttachTarget[];
  /**
   * Who can build forms and read submissions, as an access rule. Default: any signed-in team member.
   * Forms are always readable by the public, because the website has to draw them.
   */
  access?: string;
}
