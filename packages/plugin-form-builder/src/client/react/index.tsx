import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { FileUpload, FormField, PublicCaptcha, PublicForm, SubmissionResult } from "../../shared/types.js";
import { defaultValuesFor, toPublicForm, validateSubmission } from "../../shared/validate.js";
import {
  MAX_TOTAL_FILE_BYTES,
  createAttemptKey,
  encodeFile,
  loadForm as defaultLoadForm,
  mountCaptchaWidget,
  submitForm,
  type FormBlockClassNames,
} from "../index.js";

export type { FormBlockClassNames } from "../index.js";
export { loadForm, submitForm, encodeFile, createAttemptKey, toPublicForm, defaultValuesFor, validateSubmission } from "../index.js";
export type {
  FileUpload,
  FormField,
  FormFieldOption,
  FormFieldType,
  PublicCaptcha,
  PublicForm,
  SubmissionErrorCode,
  SubmissionInput,
  SubmissionResult,
} from "../index.js";

export interface FormBlockProps {
  /** Either a form slug/ID, a {@link PublicForm}, or a populated `form-builder_forms` document from a page query. */
  form?: string | PublicForm | Record<string, any>;
  /** Alias for `form` when passing a slug string: `<FormBlock formId="contact-us" />`. */
  formId?: string;
  /** Base URL of your Dyrected API when loading a form by slug. Defaults to `"/dyrected"`. */
  apiBase?: string;
  apiKey?: string;
  projectId?: string;
  /** Your site's signing proxy route. Defaults to `"/api/forms/submit"`. */
  submitUrl?: string;
  /** Optional custom loader for fetching a form by slug. */
  loadForm?: (slug: string) => Promise<PublicForm | null>;
  /** Overrides for hidden fields (or initial field values). */
  hiddenValues?: Record<string, string>;
  /** Called after the server stores the submission. */
  onSuccess?: (result: Extract<SubmissionResult, { ok: true }>) => void;
  /** Called when submission fails validation or is refused by the server. */
  onError?: (result: Extract<SubmissionResult, { ok: false }>) => void;
  /** Custom captcha renderer for custom providers or custom widget styling. */
  renderCaptcha?: (props: { captcha: PublicCaptcha; onToken: (token: string) => void; resetKey: number }) => ReactNode;
  className?: string;
  classNames?: FormBlockClassNames;
  /** Show the form title and description above the fields. Defaults to `false`. */
  showHeader?: boolean;
}

const honeypotStyle = {
  position: "absolute" as const,
  left: "-10000px",
  width: "1px",
  height: "1px",
  overflow: "hidden" as const,
};

function CaptchaSlot({
  captcha,
  onToken,
  resetKey,
  className,
}: {
  captcha: PublicCaptcha;
  onToken: (token: string) => void;
  resetKey: number;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    return mountCaptchaWidget(el, captcha, (token) => onTokenRef.current(token));
  }, [captcha.provider, captcha.siteKey, resetKey]);

  return <div ref={containerRef} data-fb-captcha={captcha.provider} className={className} />;
}

/**
 * Renders a Dyrected Form Builder form in React / Next.js.
 * Validates with the same shared rules as the server, encodes file uploads, includes a honeypot and optional
 * captcha challenge, and posts to your site's signing proxy route.
 */
export function FormBlock(props: FormBlockProps) {
  const {
    form: formProp,
    formId,
    apiBase = "/dyrected",
    apiKey,
    projectId,
    submitUrl = "/api/forms/submit",
    loadForm: customLoader,
    hiddenValues,
    onSuccess,
    onError,
    renderCaptcha,
    className,
    classNames = {},
    showHeader = false,
  } = props;

  const preloaded = useMemo(
    () => (typeof formProp === "object" && formProp !== null ? toPublicForm(formProp as Record<string, any>) : undefined),
    [formProp],
  );
  const slug = typeof formProp === "string" ? formProp : formId;
  const customLoaderRef = useRef(customLoader);
  customLoaderRef.current = customLoader;

  const [loadedForm, setLoadedForm] = useState<PublicForm | null>(preloaded ?? null);
  const [loading, setLoading] = useState<boolean>(!preloaded && Boolean(slug));
  const [loadError, setLoadError] = useState<string>("");

  const activeForm = preloaded ?? loadedForm;

  useEffect(() => {
    if (preloaded || !slug) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError("");

    const loader = customLoaderRef.current
      ? customLoaderRef.current(slug)
      : defaultLoadForm(slug, { apiBase, apiKey, projectId });

    loader.then(
      (result) => {
        if (cancelled) return;
        setLoadedForm(result);
        if (!result) setLoadError("This form could not be found.");
        setLoading(false);
      },
      (err: Error) => {
        if (cancelled) return;
        setLoadError(err?.message || "Could not load this form.");
        setLoading(false);
      },
    );

    return () => {
      cancelled = true;
    };
  }, [preloaded, slug, apiBase, apiKey, projectId]);

  const hiddenKey = useMemo(() => JSON.stringify(hiddenValues ?? {}), [hiddenValues]);
  const formSlug = activeForm?.slug ?? "";

  const [values, setValues] = useState<Record<string, unknown>>(() =>
    activeForm ? defaultValuesFor(activeForm.fields, hiddenValues) : {},
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>("");
  const [honeypot, setHoneypot] = useState<string>("");
  const [captchaToken, setCaptchaToken] = useState<string>("");
  const [captchaResetKey, setCaptchaResetKey] = useState<number>(0);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string>("");
  const [fileBusy, setFileBusy] = useState<boolean>(false);

  const attemptKeyRef = useRef<string>(createAttemptKey());
  const prevFormSlugRef = useRef<string>(formSlug);
  const prevHiddenKeyRef = useRef<string>(hiddenKey);

  useEffect(() => {
    if (!activeForm) return;
    if (prevFormSlugRef.current !== activeForm.slug) {
      prevFormSlugRef.current = activeForm.slug;
      prevHiddenKeyRef.current = hiddenKey;
      setValues(defaultValuesFor(activeForm.fields, hiddenValues));
      setErrors({});
      setFormError("");
      setSuccessMessage("");
      setCaptchaToken("");
      attemptKeyRef.current = createAttemptKey();
      return;
    }
    if (prevHiddenKeyRef.current !== hiddenKey) {
      prevHiddenKeyRef.current = hiddenKey;
      setValues((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [k, v] of Object.entries(hiddenValues ?? {})) {
          if (next[k] !== v) {
            next[k] = v;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }, [activeForm, hiddenKey, hiddenValues]);

  const setFieldValue = useCallback((name: string, value: unknown) => {
    setValues((prev) => (prev[name] === value ? prev : { ...prev, [name]: value }));
    setErrors((prev) => {
      if (!(name in prev)) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
    setFormError("");
    // A user edit starts a new submission attempt so retries reuse keys only for the same payload.
    attemptKeyRef.current = createAttemptKey();
  }, []);

  const handleFileChange = useCallback(
    async (field: FormField, fileList: FileList | null) => {
      const files = fileList ? Array.from(fileList) : [];
      if (files.length === 0) {
        setFieldValue(field.name, []);
        return;
      }
      const totalSize = files.reduce((sum, file) => sum + file.size, 0);
      if (totalSize > MAX_TOTAL_FILE_BYTES) {
        setErrors((prev) => ({
          ...prev,
          [field.name]: `All attached files together must be ${Math.round((MAX_TOTAL_FILE_BYTES / 1024 / 1024) * 10) / 10} MB or smaller.`,
        }));
        return;
      }
      setFileBusy(true);
      try {
        const encoded: FileUpload[] = await Promise.all(files.map(encodeFile));
        setFieldValue(field.name, encoded);
      } catch {
        setErrors((prev) => ({ ...prev, [field.name]: `Could not read ${field.label}.` }));
      } finally {
        setFileBusy(false);
      }
    },
    [setFieldValue],
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeForm || submitting || fileBusy) return;

    const mergedValues: Record<string, unknown> = { ...values };
    for (const [k, v] of Object.entries(hiddenValues ?? {})) {
      if (mergedValues[k] === undefined || mergedValues[k] === "") mergedValues[k] = v;
    }

    const checked = validateSubmission(activeForm.fields, mergedValues);
    if (Object.keys(checked.errors).length > 0) {
      setErrors(checked.errors);
      setFormError("Please fix the highlighted fields.");
      return;
    }

    if (activeForm.captcha && !captchaToken) {
      setFormError("Please complete the verification check before sending.");
      return;
    }

    setSubmitting(true);
    setFormError("");
    setErrors({});

    const result = await submitForm(
      {
        form: activeForm.slug,
        values: checked.values,
        key: attemptKeyRef.current,
        ...(captchaToken ? { captchaToken } : {}),
        ...(honeypot ? { website: honeypot } : {}),
      },
      { endpoint: submitUrl },
    );

    setSubmitting(false);

    if (result.ok) {
      setSuccessMessage(result.message || activeForm.successMessage || "Thank you.");
      setValues(defaultValuesFor(activeForm.fields, hiddenValues));
      setCaptchaToken("");
      setCaptchaResetKey((key) => key + 1);
      attemptKeyRef.current = createAttemptKey();
      onSuccess?.(result);
      if (result.redirectUrl && typeof window !== "undefined") {
        window.location.assign(result.redirectUrl);
      }
      return;
    }

    setFormError(result.message || "Could not send your submission.");
    if (result.fields) setErrors(result.fields);
    if (result.code === "captcha") {
      setCaptchaToken("");
      setCaptchaResetKey((key) => key + 1);
    }
    if (result.code !== "unavailable") {
      attemptKeyRef.current = createAttemptKey();
    }
    onError?.(result);
  };

  if (loading) {
    return (
      <div data-fb-root="" data-fb-state="loading" className={[className, classNames.root, classNames.loading].filter(Boolean).join(" ") || undefined}>
        Loading form…
      </div>
    );
  }

  if (loadError || !activeForm) {
    return (
      <div role="alert" data-fb-root="" data-fb-state="error" className={[className, classNames.root, classNames.formError].filter(Boolean).join(" ") || undefined}>
        {loadError || "Form not found."}
      </div>
    );
  }

  if (successMessage) {
    return (
      <div
        role="status"
        data-fb-root={activeForm.slug}
        data-fb-state="success"
        className={[className, classNames.root, classNames.success].filter(Boolean).join(" ") || undefined}
      >
        <p>{successMessage}</p>
      </div>
    );
  }

  const rootClass = [className, classNames.root].filter(Boolean).join(" ") || undefined;

  return (
    <div data-fb-root={activeForm.slug} data-fb-state={submitting ? "submitting" : "idle"} className={rootClass}>
      {showHeader && (
        <div data-fb-header="">
          <h2 className={classNames.title}>{activeForm.name}</h2>
          {activeForm.description && <p className={classNames.description}>{activeForm.description}</p>}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate data-fb-form={activeForm.slug} className={classNames.form}>
        <div aria-hidden="true" style={honeypotStyle}>
          <label htmlFor={`fb-hp-${activeForm.slug}`}>Website</label>
          <input
            id={`fb-hp-${activeForm.slug}`}
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(event) => setHoneypot(event.target.value)}
          />
        </div>

        {activeForm.fields.map((field) => {
          const id = `fb-${activeForm.slug}-${field.name}`;
          const error = errors[field.name];
          const helpId = field.helpText ? `${id}-help` : undefined;
          const errorId = error ? `${id}-error` : undefined;
          const describedBy = [helpId, errorId].filter(Boolean).join(" ") || undefined;

          if (field.type === "hidden") {
            return (
              <input
                key={field.name}
                type="hidden"
                name={field.name}
                value={String(values[field.name] ?? field.defaultValue ?? "")}
              />
            );
          }

          if (field.type === "checkbox") {
            return (
              <div key={field.name} data-fb-field={field.name} data-fb-type="checkbox" className={classNames.field}>
                <label htmlFor={id} className={classNames.checkboxWrap}>
                  <input
                    id={id}
                    name={field.name}
                    type="checkbox"
                    checked={Boolean(values[field.name])}
                    required={Boolean(field.required)}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={describedBy}
                    className={classNames.checkbox}
                    onChange={(event) => setFieldValue(field.name, event.target.checked)}
                  />
                  <span>
                    {field.label}
                    {field.required ? " *" : ""}
                  </span>
                </label>
                {field.helpText && (
                  <p id={helpId} data-fb-help="" className={classNames.help}>
                    {field.helpText}
                  </p>
                )}
                {error && (
                  <p id={errorId} role="alert" data-fb-error="" className={classNames.error}>
                    {error}
                  </p>
                )}
              </div>
            );
          }

          return (
            <div key={field.name} data-fb-field={field.name} data-fb-type={field.type} className={classNames.field}>
              <label htmlFor={id} className={classNames.label}>
                {field.label}
                {field.required ? " *" : ""}
              </label>

              {field.type === "select" ? (
                <select
                  id={id}
                  name={field.name}
                  value={String(values[field.name] ?? "")}
                  required={Boolean(field.required)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={describedBy}
                  className={classNames.select}
                  onChange={(event) => setFieldValue(field.name, event.target.value)}
                >
                  <option value="">{field.placeholder || "Choose an option"}</option>
                  {(field.options ?? []).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : field.type === "file" ? (
                <input
                  id={id}
                  name={field.name}
                  type="file"
                  accept={field.accept || undefined}
                  multiple={Boolean(field.multiple)}
                  required={Boolean(field.required)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={describedBy}
                  className={classNames.fileInput}
                  onChange={(event) => void handleFileChange(field, event.target.files)}
                />
              ) : field.type === "text" && field.multiline ? (
                <textarea
                  id={id}
                  name={field.name}
                  value={String(values[field.name] ?? "")}
                  placeholder={field.placeholder}
                  required={Boolean(field.required)}
                  maxLength={field.maxLength}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={describedBy}
                  className={classNames.textarea}
                  onChange={(event) => setFieldValue(field.name, event.target.value)}
                />
              ) : (
                <input
                  id={id}
                  name={field.name}
                  type={field.type === "phone" ? "tel" : field.type}
                  value={String(values[field.name] ?? "")}
                  placeholder={field.placeholder}
                  required={Boolean(field.required)}
                  maxLength={field.type === "text" ? field.maxLength : undefined}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={describedBy}
                  className={classNames.input}
                  onChange={(event) => setFieldValue(field.name, event.target.value)}
                />
              )}

              {field.helpText && (
                <p id={helpId} data-fb-help="" className={classNames.help}>
                  {field.helpText}
                </p>
              )}
              {error && (
                <p id={errorId} role="alert" data-fb-error="" className={classNames.error}>
                  {error}
                </p>
              )}
            </div>
          );
        })}

        {activeForm.captcha &&
          (renderCaptcha ? (
            <div data-fb-captcha={activeForm.captcha.provider} className={classNames.captcha}>
              {renderCaptcha({
                captcha: activeForm.captcha,
                onToken: setCaptchaToken,
                resetKey: captchaResetKey,
              })}
            </div>
          ) : (
            <CaptchaSlot
              captcha={activeForm.captcha}
              onToken={setCaptchaToken}
              resetKey={captchaResetKey}
              className={classNames.captcha}
            />
          ))}

        {formError && (
          <p role="alert" data-fb-form-error="" className={classNames.formError}>
            {formError}
          </p>
        )}

        <button
          type="submit"
          data-fb-submit=""
          disabled={submitting || fileBusy}
          className={classNames.submit}
        >
          {submitting ? "Sending…" : fileBusy ? "Reading file…" : activeForm.submitLabel || "Send"}
        </button>
      </form>
    </div>
  );
}
