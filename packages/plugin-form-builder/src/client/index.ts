import { FORMS, MAX_TOTAL_FILE_BYTES, type FileUpload, type PublicCaptcha, type PublicForm, type SubmissionInput, type SubmissionResult } from "../shared/types.js";
import { toPublicForm } from "../shared/validate.js";

export { FORMS, FORM_BLOCK, SUBMISSIONS, SUBMIT_ENDPOINT, SIGNATURE_HEADER, MAX_TOTAL_FILE_BYTES, FIELD_TYPES, LIMITS, SUBMISSION_STATUSES } from "../shared/types.js";
export type {
  FileUpload,
  FormField,
  FormFieldOption,
  FormFieldType,
  PublicCaptcha,
  PublicForm,
  SignedSubmission,
  SubmissionErrorCode,
  SubmissionInput,
  SubmissionResult,
  SubmissionStatus,
} from "../shared/types.js";
export { acceptedTypes, base64Bytes, defaultValuesFor, formProblems, toCsv, toPublicForm, totalFileBytes, typeAccepted, validateSubmission } from "../shared/validate.js";

export interface LoadFormOptions {
  /** Base URL of your Dyrected API, for example `"/dyrected"` or `"https://cms.example.com"`. */
  apiBase?: string;
  apiKey?: string;
  projectId?: string;
  fetch?: typeof globalThis.fetch;
}

/**
 * Loads a public form definition by slug (or document ID) from Dyrected's REST API.
 * Returns `null` when no form matches.
 */
export async function loadForm(slugOrId: string, options: LoadFormOptions = {}): Promise<PublicForm | null> {
  const base = (options.apiBase ?? "/dyrected").replace(/\/+$/, "");
  const params = new URLSearchParams();
  params.set("where[slug][equals]", slugOrId);
  params.set("limit", "1");
  params.set("depth", "0");
  if (options.projectId) params.set("projectId", options.projectId);

  const headers: Record<string, string> = {};
  if (options.apiKey) headers["x-api-key"] = options.apiKey;

  const runFetch = options.fetch ?? globalThis.fetch;
  const response = await runFetch(`${base}/api/collections/${FORMS}?${params.toString()}`, { headers });
  if (!response.ok) {
    throw new Error(`Could not load form "${slugOrId}" (HTTP ${response.status}).`);
  }
  const json = (await response.json()) as { docs?: Array<Record<string, unknown>> };
  const doc = json.docs?.[0];
  if (doc) return toPublicForm(doc);

  // Fall back to direct document ID lookup so `<FormBlock form={block.form} />` works even at `depth: 0`.
  const idParams = new URLSearchParams({ depth: "0" });
  if (options.projectId) idParams.set("projectId", options.projectId);
  const byId = await runFetch(`${base}/api/collections/${FORMS}/${encodeURIComponent(slugOrId)}?${idParams.toString()}`, { headers });
  if (byId.status === 404) return null;
  if (!byId.ok) return null;
  const idDoc = (await byId.json()) as Record<string, unknown> | null;
  return idDoc && typeof idDoc === "object" && "slug" in idDoc ? toPublicForm(idDoc) : null;
}

/** Generates a random idempotency key for one submission attempt. */
export function createAttemptKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `fb-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Reads a browser `File` into the JSON-safe {@link FileUpload} format the form endpoint validates. */
export async function encodeFile(file: File): Promise<FileUpload> {
  const buffer = await file.arrayBuffer();
  return {
    name: file.name || "file",
    type: file.type || "application/octet-stream",
    data: bytesToBase64(new Uint8Array(buffer)),
  };
}

export interface SubmitFormOptions {
  /** Your site's signing proxy route. Defaults to `"/api/forms/submit"`. */
  endpoint?: string;
  fetch?: typeof globalThis.fetch;
}

/** Posts a browser submission to your site's signing route and returns the structured outcome. */
export async function submitForm(input: SubmissionInput, options: SubmitFormOptions = {}): Promise<SubmissionResult> {
  const runFetch = options.fetch ?? globalThis.fetch;
  const endpoint = options.endpoint ?? "/api/forms/submit";
  let response: Response;
  try {
    response = await runFetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    return { ok: false, code: "unavailable", message: "Could not send the form. Check your connection and try again." };
  }
  try {
    return (await response.json()) as SubmissionResult;
  } catch {
    return { ok: false, code: "unavailable", message: "Could not send the form. Please try again in a moment." };
  }
}

const scriptLoads = new Map<string, Promise<void>>();

function loadScript(src: string): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  const existing = scriptLoads.get(src);
  if (existing) return existing;
  const promise = new Promise<void>((resolve, reject) => {
    const found = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (found) {
      found.addEventListener("load", () => resolve(), { once: true });
      found.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), { once: true });
      if ((found as any).dataset.loaded === "true") resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.defer = true;
    script.addEventListener(
      "load",
      () => {
        script.dataset.loaded = "true";
        resolve();
      },
      { once: true },
    );
    script.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), { once: true });
    document.head.appendChild(script);
  });
  scriptLoads.set(src, promise);
  return promise;
}

/**
 * Loads and mounts Turnstile, reCAPTCHA, or hCaptcha into `container` on demand.
 * Returns a cleanup function that removes the widget when the form unmounts or resets.
 */
export function mountCaptchaWidget(
  container: HTMLElement,
  captcha: PublicCaptcha,
  onToken: (token: string) => void,
): () => void {
  if (typeof window === "undefined" || !captcha.siteKey) return () => {};
  let disposed = false;
  let widgetId: unknown;
  const win = window as Record<string, any>;

  const cleanup = () => {
    disposed = true;
    if (widgetId !== undefined) {
      try {
        if (captcha.provider === "turnstile" && win.turnstile?.remove) win.turnstile.remove(widgetId);
        if (captcha.provider === "hcaptcha" && win.hcaptcha?.remove) win.hcaptcha.remove(widgetId);
      } catch {
        // Ignore teardown errors from third-party scripts.
      }
    }
    container.innerHTML = "";
  };

  if (captcha.provider === "turnstile") {
    loadScript("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit")
      .then(() => {
        if (disposed || !win.turnstile?.render) return;
        widgetId = win.turnstile.render(container, {
          sitekey: captcha.siteKey,
          callback: (token: string) => !disposed && onToken(token),
          "expired-callback": () => !disposed && onToken(""),
        });
      })
      .catch(() => {});
    return cleanup;
  }

  if (captcha.provider === "recaptcha") {
    loadScript("https://www.google.com/recaptcha/api.js?render=explicit")
      .then(() => {
        if (disposed || !win.grecaptcha?.ready) return;
        win.grecaptcha.ready(() => {
          if (disposed || !win.grecaptcha?.render) return;
          widgetId = win.grecaptcha.render(container, {
            sitekey: captcha.siteKey,
            callback: (token: string) => !disposed && onToken(token),
            "expired-callback": () => !disposed && onToken(""),
          });
        });
      })
      .catch(() => {});
    return cleanup;
  }

  if (captcha.provider === "hcaptcha") {
    loadScript("https://js.hcaptcha.com/1/api.js?render=explicit")
      .then(() => {
        if (disposed || !win.hcaptcha?.render) return;
        widgetId = win.hcaptcha.render(container, {
          sitekey: captcha.siteKey,
          callback: (token: string) => !disposed && onToken(token),
          "expired-callback": () => !disposed && onToken(""),
        });
      })
      .catch(() => {});
    return cleanup;
  }

  return cleanup;
}

/** Shared CSS-class overrides accepted by both React and Vue `FormBlock`. */
export interface FormBlockClassNames {
  root?: string;
  title?: string;
  description?: string;
  form?: string;
  field?: string;
  label?: string;
  input?: string;
  textarea?: string;
  select?: string;
  checkboxWrap?: string;
  checkbox?: string;
  fileInput?: string;
  help?: string;
  error?: string;
  formError?: string;
  captcha?: string;
  submit?: string;
  success?: string;
  loading?: string;
}

/** Utility guard for checking whether a list of browser `File` objects exceeds the total upload limit. */
export function filesWithinLimit(files: readonly File[]): boolean {
  const total = files.reduce((sum, file) => sum + file.size, 0);
  return total <= MAX_TOTAL_FILE_BYTES;
}
