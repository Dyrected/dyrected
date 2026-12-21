import { computed, defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type PropType } from "vue";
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

const honeypotStyle = {
  position: "absolute",
  left: "-10000px",
  width: "1px",
  height: "1px",
  overflow: "hidden",
} as const;

const CaptchaWidget = defineComponent({
  name: "FormBuilderCaptcha",
  props: {
    captcha: { type: Object as PropType<PublicCaptcha>, required: true },
    resetKey: { type: Number, required: true },
    className: { type: String, default: undefined },
  },
  emits: ["token"],
  setup(props, { emit }) {
    const container = ref<HTMLElement | null>(null);
    let teardown: (() => void) | undefined;

    const mount = () => {
      teardown?.();
      teardown = undefined;
      if (!container.value) return;
      teardown = mountCaptchaWidget(container.value, props.captcha, (token) => emit("token", token));
    };

    onMounted(mount);
    watch(() => [props.captcha.provider, props.captcha.siteKey, props.resetKey], mount);
    onBeforeUnmount(() => teardown?.());

    return () => h("div", { ref: container, "data-fb-captcha": props.captcha.provider, class: props.className });
  },
});

/**
 * Renders a Dyrected Form Builder form in Vue 3 / Nuxt 3–4.
 * Pure TypeScript `h()` component with full SSR safety and the exact same props and behavior as the React `FormBlock`.
 */
export const FormBlock = defineComponent({
  name: "FormBlock",
  props: {
    form: { type: [String, Object] as PropType<string | PublicForm | Record<string, any>>, default: undefined },
    formId: { type: String, default: undefined },
    apiBase: { type: String, default: "/dyrected" },
    apiKey: { type: String, default: undefined },
    projectId: { type: String, default: undefined },
    submitUrl: { type: String, default: "/api/forms/submit" },
    loadForm: { type: Function as PropType<(slug: string) => Promise<PublicForm | null>>, default: undefined },
    hiddenValues: { type: Object as PropType<Record<string, string>>, default: undefined },
    classNames: { type: Object as PropType<FormBlockClassNames>, default: () => ({}) },
    showHeader: { type: Boolean, default: false },
  },
  emits: {
    success: (_result: Extract<SubmissionResult, { ok: true }>) => true,
    error: (_result: Extract<SubmissionResult, { ok: false }>) => true,
  },
  setup(props, { emit, slots }) {
    const preloaded = computed(() =>
      typeof props.form === "object" && props.form !== null ? toPublicForm(props.form as Record<string, any>) : undefined,
    );
    const slug = computed(() => (typeof props.form === "string" ? props.form : props.formId));

    const loadedForm = ref<PublicForm | null>(preloaded.value ?? null);
    const loading = ref(!preloaded.value && Boolean(slug.value));
    const loadError = ref("");

    const activeForm = computed(() => preloaded.value ?? loadedForm.value);

    const values = ref<Record<string, unknown>>(
      activeForm.value ? defaultValuesFor(activeForm.value.fields, props.hiddenValues) : {},
    );
    const errors = ref<Record<string, string>>({});
    const formError = ref("");
    const honeypot = ref("");
    const captchaToken = ref("");
    const captchaResetKey = ref(0);
    const submitting = ref(false);
    const fileBusy = ref(false);
    const successMessage = ref("");
    let attemptKey = createAttemptKey();
    let requestToken = 0;

    const loadIfNeeded = async () => {
      if (preloaded.value || !slug.value) {
        loading.value = false;
        return;
      }
      const id = ++requestToken;
      loading.value = true;
      loadError.value = "";
      try {
        const result = props.loadForm
          ? await props.loadForm(slug.value)
          : await defaultLoadForm(slug.value, {
              apiBase: props.apiBase,
              apiKey: props.apiKey,
              projectId: props.projectId,
            });
        if (id !== requestToken) return;
        loadedForm.value = result;
        if (!result) loadError.value = "This form could not be found.";
      } catch (err: any) {
        if (id !== requestToken) return;
        loadError.value = err?.message || "Could not load this form.";
      } finally {
        if (id === requestToken) loading.value = false;
      }
    };

    watch([preloaded, slug, () => props.apiBase, () => props.apiKey, () => props.projectId], loadIfNeeded, {
      immediate: true,
    });

    watch(
      () => activeForm.value?.slug,
      (nextSlug, prevSlug) => {
        if (!activeForm.value || nextSlug === prevSlug) return;
        values.value = defaultValuesFor(activeForm.value.fields, props.hiddenValues);
        errors.value = {};
        formError.value = "";
        successMessage.value = "";
        captchaToken.value = "";
        attemptKey = createAttemptKey();
      },
    );

    watch(
      () => props.hiddenValues,
      (next) => {
        if (!next) return;
        values.value = { ...values.value, ...next };
      },
      { deep: true },
    );

    const setFieldValue = (name: string, value: unknown) => {
      values.value = { ...values.value, [name]: value };
      if (name in errors.value) {
        const next = { ...errors.value };
        delete next[name];
        errors.value = next;
      }
      formError.value = "";
      attemptKey = createAttemptKey();
    };

    const handleFileChange = async (field: FormField, fileList: FileList | null) => {
      const files = fileList ? Array.from(fileList) : [];
      if (files.length === 0) {
        setFieldValue(field.name, []);
        return;
      }
      const totalSize = files.reduce((sum, file) => sum + file.size, 0);
      if (totalSize > MAX_TOTAL_FILE_BYTES) {
        errors.value = {
          ...errors.value,
          [field.name]: `All attached files together must be ${Math.round((MAX_TOTAL_FILE_BYTES / 1024 / 1024) * 10) / 10} MB or smaller.`,
        };
        return;
      }
      fileBusy.value = true;
      try {
        const encoded: FileUpload[] = await Promise.all(files.map(encodeFile));
        setFieldValue(field.name, encoded);
      } catch {
        errors.value = { ...errors.value, [field.name]: `Could not read ${field.label}.` };
      } finally {
        fileBusy.value = false;
      }
    };

    const handleSubmit = async (event: Event) => {
      event.preventDefault();
      const form = activeForm.value;
      if (!form || submitting.value || fileBusy.value) return;

      const merged: Record<string, unknown> = { ...values.value };
      for (const [k, v] of Object.entries(props.hiddenValues ?? {})) {
        if (merged[k] === undefined || merged[k] === "") merged[k] = v;
      }

      const checked = validateSubmission(form.fields, merged);
      if (Object.keys(checked.errors).length > 0) {
        errors.value = checked.errors;
        formError.value = "Please fix the highlighted fields.";
        return;
      }

      if (form.captcha && !captchaToken.value) {
        formError.value = "Please complete the verification check before sending.";
        return;
      }

      submitting.value = true;
      formError.value = "";
      errors.value = {};

      const result = await submitForm(
        {
          form: form.slug,
          values: checked.values,
          key: attemptKey,
          ...(captchaToken.value ? { captchaToken: captchaToken.value } : {}),
          ...(honeypot.value ? { website: honeypot.value } : {}),
        },
        { endpoint: props.submitUrl },
      );

      submitting.value = false;

      if (result.ok) {
        successMessage.value = result.message || form.successMessage || "Thank you.";
        values.value = defaultValuesFor(form.fields, props.hiddenValues);
        captchaToken.value = "";
        captchaResetKey.value += 1;
        attemptKey = createAttemptKey();
        emit("success", result);
        if (result.redirectUrl && typeof window !== "undefined") {
          window.location.assign(result.redirectUrl);
        }
        return;
      }

      formError.value = result.message || "Could not send your submission.";
      if (result.fields) errors.value = result.fields;
      if (result.code === "captcha") {
        captchaToken.value = "";
        captchaResetKey.value += 1;
      }
      if (result.code !== "unavailable") {
        attemptKey = createAttemptKey();
      }
      emit("error", result);
    };

    return () => {
      const cn = props.classNames;

      if (loading.value) {
        return h("div", { "data-fb-root": "", "data-fb-state": "loading", class: [cn.root, cn.loading] }, "Loading form…");
      }

      if (loadError.value || !activeForm.value) {
        return h(
          "div",
          { role: "alert", "data-fb-root": "", "data-fb-state": "error", class: [cn.root, cn.formError] },
          loadError.value || "Form not found.",
        );
      }

      const form = activeForm.value;

      if (successMessage.value) {
        return h(
          "div",
          { role: "status", "data-fb-root": form.slug, "data-fb-state": "success", class: [cn.root, cn.success] },
          [h("p", null, successMessage.value)],
        );
      }

      const children = [
        h("div", { "aria-hidden": "true", style: honeypotStyle }, [
          h("label", { for: `fb-hp-${form.slug}` }, "Website"),
          h("input", {
            id: `fb-hp-${form.slug}`,
            name: "website",
            type: "text",
            tabindex: -1,
            autocomplete: "off",
            value: honeypot.value,
            onInput: (event: Event) => {
              honeypot.value = (event.target as HTMLInputElement).value;
            },
          }),
        ]),
        ...form.fields.map((field) => {
          const id = `fb-${form.slug}-${field.name}`;
          const error = errors.value[field.name];
          const helpId = field.helpText ? `${id}-help` : undefined;
          const errorId = error ? `${id}-error` : undefined;
          const describedBy = [helpId, errorId].filter(Boolean).join(" ") || undefined;

          if (field.type === "hidden") {
            return h("input", {
              key: field.name,
              type: "hidden",
              name: field.name,
              value: String(values.value[field.name] ?? field.defaultValue ?? ""),
            });
          }

          if (field.type === "checkbox") {
            return h(
              "div",
              { key: field.name, "data-fb-field": field.name, "data-fb-type": "checkbox", class: cn.field },
              [
                h("label", { for: id, class: cn.checkboxWrap }, [
                  h("input", {
                    id,
                    name: field.name,
                    type: "checkbox",
                    checked: Boolean(values.value[field.name]),
                    required: Boolean(field.required),
                    "aria-invalid": error ? true : undefined,
                    "aria-describedby": describedBy,
                    class: cn.checkbox,
                    onChange: (event: Event) => setFieldValue(field.name, (event.target as HTMLInputElement).checked),
                  }),
                  h("span", null, `${field.label}${field.required ? " *" : ""}`),
                ]),
                field.helpText ? h("p", { id: helpId, "data-fb-help": "", class: cn.help }, field.helpText) : null,
                error ? h("p", { id: errorId, role: "alert", "data-fb-error": "", class: cn.error }, error) : null,
              ],
            );
          }

          let control;
          if (field.type === "select") {
            control = h(
              "select",
              {
                id,
                name: field.name,
                value: String(values.value[field.name] ?? ""),
                required: Boolean(field.required),
                "aria-invalid": error ? true : undefined,
                "aria-describedby": describedBy,
                class: cn.select,
                onChange: (event: Event) => setFieldValue(field.name, (event.target as HTMLSelectElement).value),
              },
              [
                h("option", { value: "" }, field.placeholder || "Choose an option"),
                ...(field.options ?? []).map((opt) => h("option", { key: opt.value, value: opt.value }, opt.label)),
              ],
            );
          } else if (field.type === "file") {
            control = h("input", {
              id,
              name: field.name,
              type: "file",
              accept: field.accept || undefined,
              multiple: Boolean(field.multiple),
              required: Boolean(field.required),
              "aria-invalid": error ? true : undefined,
              "aria-describedby": describedBy,
              class: cn.fileInput,
              onChange: (event: Event) => void handleFileChange(field, (event.target as HTMLInputElement).files),
            });
          } else if (field.type === "text" && field.multiline) {
            control = h("textarea", {
              id,
              name: field.name,
              value: String(values.value[field.name] ?? ""),
              placeholder: field.placeholder,
              required: Boolean(field.required),
              maxlength: field.maxLength,
              "aria-invalid": error ? true : undefined,
              "aria-describedby": describedBy,
              class: cn.textarea,
              onInput: (event: Event) => setFieldValue(field.name, (event.target as HTMLTextAreaElement).value),
            });
          } else {
            control = h("input", {
              id,
              name: field.name,
              type: field.type === "phone" ? "tel" : field.type,
              value: String(values.value[field.name] ?? ""),
              placeholder: field.placeholder,
              required: Boolean(field.required),
              maxlength: field.type === "text" ? field.maxLength : undefined,
              "aria-invalid": error ? true : undefined,
              "aria-describedby": describedBy,
              class: cn.input,
              onInput: (event: Event) => setFieldValue(field.name, (event.target as HTMLInputElement).value),
            });
          }

          return h("div", { key: field.name, "data-fb-field": field.name, "data-fb-type": field.type, class: cn.field }, [
            h("label", { for: id, class: cn.label }, `${field.label}${field.required ? " *" : ""}`),
            control,
            field.helpText ? h("p", { id: helpId, "data-fb-help": "", class: cn.help }, field.helpText) : null,
            error ? h("p", { id: errorId, role: "alert", "data-fb-error": "", class: cn.error }, error) : null,
          ]);
        }),
      ];

      if (form.captcha) {
        const captchaNode = slots.captcha
          ? h("div", { "data-fb-captcha": form.captcha.provider, class: cn.captcha }, [
              slots.captcha({
                captcha: form.captcha,
                onToken: (token: string) => {
                  captchaToken.value = token;
                },
                resetKey: captchaResetKey.value,
              }),
            ])
          : h(CaptchaWidget, {
              captcha: form.captcha,
              resetKey: captchaResetKey.value,
              className: cn.captcha,
              onToken: (token: string) => {
                captchaToken.value = token;
              },
            });
        children.push(captchaNode);
      }

      if (formError.value) {
        children.push(h("p", { role: "alert", "data-fb-form-error": "", class: cn.formError }, formError.value));
      }

      children.push(
        h(
          "button",
          {
            type: "submit",
            "data-fb-submit": "",
            disabled: submitting.value || fileBusy.value,
            class: cn.submit,
          },
          submitting.value ? "Sending…" : fileBusy.value ? "Reading file…" : form.submitLabel || "Send",
        ),
      );

      return h(
        "div",
        { "data-fb-root": form.slug, "data-fb-state": submitting.value ? "submitting" : "idle", class: cn.root },
        [
          props.showHeader
            ? h("div", { "data-fb-header": "" }, [
                h("h2", { class: cn.title }, form.name),
                form.description ? h("p", { class: cn.description }, form.description) : null,
              ])
            : null,
          h("form", { onSubmit: handleSubmit, novalidate: true, "data-fb-form": form.slug, class: cn.form }, children),
        ],
      );
    };
  },
});
