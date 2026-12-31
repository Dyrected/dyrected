/**
 * The "Edit this page" button for a website's signed-in editors.
 *
 * Framework packages are thin wrappers around this file. It has no imports, so a
 * website that uses it does not pull the rest of Dyrected into its visitors' bundle.
 *
 * The hint cookie only decides whether the button is drawn. It is never a permission:
 * the admin and the API check access as they always do.
 */

/** Fragment the admin adds to its links so a website on another origin learns this browser is an editor's. */
export const EDIT_HINT_FRAGMENT = "dy-edit";

const DEFAULT_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
const BROWSER_MAX_AGE_SECONDS = 60 * 60 * 24 * 400;

/** What a page on the website shows, so the button knows which editor to open. */
export interface EditTarget {
  /** Collection slug. Needs `id`. */
  collection?: string;
  /** Document ID within `collection`. */
  id?: string | number;
  /** Global slug. */
  global?: string;
  /** Menu wording for a global, for example `"header"` in "Edit header". Defaults to the slug. */
  label?: string;
  /**
   * Set this for content on every page, such as a header or footer. It is then listed in the
   * button's menu and never becomes what "Edit this page" opens.
   */
  shared?: boolean;
}

export interface EditBarOptions {
  /** Where the admin is mounted. A path on this website, or a full URL. @default "/admin" */
  adminUrl?: string;
  /** Project ID, when the project uses one. Must match the one the admin uses. */
  projectId?: string;
  /** The words on the button. @default "Edit this page" */
  label?: string;
  /** Which bottom corner the button sits in. Move it if it covers a chat widget. @default "bottom-right" */
  position?: "bottom-right" | "bottom-left";
  /** Where the button goes on a page with no edit target. Without it the button is hidden there. */
  fallbackUrl?: string;
  /** Server route that sets the cookie, so Safari keeps it longer than 7 days. */
  hintRoute?: string;
  /** How long this browser counts as an editor's, in seconds. @default 31536000 (365 days) */
  cookieMaxAgeSeconds?: number;
}

interface Registry {
  targets: Set<EditTarget>;
  listeners: Set<() => void>;
}

/** Kept on `globalThis` so two copies of this module in one bundle still share it. */
function registry(): Registry {
  const host = globalThis as typeof globalThis & { __dyrectedEditTargets?: Registry };
  host.__dyrectedEditTargets ??= { targets: new Set(), listeners: new Set() };
  return host.__dyrectedEditTargets;
}

/** Declare what the current page shows. Returns a function that takes the declaration back. */
export function registerEditTarget(target: EditTarget): () => void {
  const hasDocument = Boolean(target.collection) && target.id !== undefined && target.id !== null && target.id !== "";
  if (!hasDocument && !target.global) return () => {};

  const { targets, listeners } = registry();
  const entry: EditTarget = hasDocument
    ? { collection: target.collection, id: target.id }
    : { global: target.global, label: target.label, shared: target.shared };
  targets.add(entry);
  listeners.forEach((listener) => listener());

  return () => {
    targets.delete(entry);
    listeners.forEach((listener) => listener());
  };
}

export function subscribeEditTargets(listener: () => void): () => void {
  const { listeners } = registry();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The page's main target and the others for the menu. A document wins over a global. */
export function resolveEditTargets(): { primary: EditTarget | null; secondary: EditTarget[] } {
  const all = [...registry().targets];
  const document = all.filter((target) => target.collection).pop();
  const globals = new Map<string, EditTarget>();
  for (const target of all) {
    if (!target.global) continue;
    const known = globals.get(target.global);
    // `useLivePreview` registers a global without a label or `shared`, so keep whichever was given.
    globals.set(target.global, {
      global: target.global,
      label: known?.label ?? target.label,
      shared: known?.shared || target.shared,
    });
  }
  const list = [...globals.values()];
  const primary = document ?? list.find((target) => !target.shared) ?? null;
  return { primary, secondary: list.filter((target) => target !== primary) };
}

/** Link to the editor for a target, with the live preview showing. The admin routes after the `#`. */
export function buildEditUrl(adminUrl: string, target: EditTarget): string {
  const base = adminUrl.replace(/#.*$/, "").replace(/\/+$/, "") || "/";
  const path = target.collection
    ? `/collections/${encodeURIComponent(target.collection)}/${encodeURIComponent(String(target.id))}/edit`
    : `/globals/${encodeURIComponent(target.global ?? "")}/edit`;
  return `${base}#${path}?view=preview`;
}

export function editHintCookieName(projectId?: string): string {
  return projectId ? `dy_edit_hint_${projectId.replace(/[^A-Za-z0-9_-]/g, "_")}` : "dy_edit_hint";
}

/** The `Set-Cookie` value for the hint. Also used by the server routes. */
export function editHintCookie(projectId: string | undefined, maxAgeSeconds = DEFAULT_MAX_AGE_SECONDS, secure = false): string {
  const maxAge = Math.max(0, Math.min(Math.floor(maxAgeSeconds), BROWSER_MAX_AGE_SECONDS));
  return `${editHintCookieName(projectId)}=1; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/**
 * The `Set-Cookie` value a server route answers with. `query` is what the button sent;
 * `fallbackProjectId` is the server's own setting, for a button that sends none.
 */
export function editHintCookieFromQuery(query: URLSearchParams, fallbackProjectId: string | undefined, secure: boolean): string {
  const maxAge = query.has("maxAge") ? Number(query.get("maxAge")) : undefined;
  const projectId = query.get("projectId")?.slice(0, 128) || fallbackProjectId;
  return editHintCookie(projectId, Number.isFinite(maxAge) ? maxAge : undefined, secure);
}

export function hasEditHint(projectId?: string): boolean {
  if (typeof document === "undefined") return false;
  const wanted = `${editHintCookieName(projectId)}=1`;
  return document.cookie.split(";").some((part) => part.trim() === wanted);
}

export function setEditHint(projectId?: string, maxAgeSeconds?: number): void {
  if (typeof document === "undefined") return;
  document.cookie = editHintCookie(projectId, maxAgeSeconds, window.location.protocol === "https:");
}

export function clearEditHint(projectId?: string): void {
  if (typeof document === "undefined") return;
  document.cookie = `${editHintCookieName(projectId)}=; Path=/; Max-Age=0; SameSite=Lax`;
}

const offKey = (projectId?: string) => `${editHintCookieName(projectId)}_off`;

/** Whether the editor chose "Turn off edit bar" in this browser. */
export function isEditBarTurnedOff(projectId?: string): boolean {
  try {
    return window.localStorage.getItem(offKey(projectId)) === "1";
  } catch {
    return false;
  }
}

/** Add the fragment to a link to the website. A link that already has a fragment is left alone. */
export function withEditHintFragment(url: string): string {
  return url.includes("#") ? url : `${url}#${EDIT_HINT_FRAGMENT}`;
}

const STYLES = `
:host {
  all: initial !important;
  position: fixed !important;
  z-index: 40 !important;
  bottom: calc(16px + env(safe-area-inset-bottom, 0px)) !important;
  right: 16px !important;
}
:host([data-position="bottom-left"]) { right: auto !important; left: 16px !important; }
@media print { :host { display: none !important; } }
* { box-sizing: border-box; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
.bar, .menu {
  background: #17181c;
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.24);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.24);
}
.bar { display: flex; align-items: center; border-radius: 999px; padding: 2px; }
.menu {
  position: absolute; bottom: calc(100% + 8px); right: 0;
  display: flex; flex-direction: column; min-width: 200px; max-width: calc(100vw - 32px);
  border-radius: 12px; padding: 4px;
}
:host([data-position="bottom-left"]) .menu { right: auto; left: 0; }
.menu[hidden] { display: none; }
a, button {
  display: flex; align-items: center; gap: 8px;
  min-height: 44px; margin: 0; border: 0; background: transparent; color: inherit;
  font-size: 14px; line-height: 20px; font-weight: 600; text-decoration: none; white-space: nowrap; cursor: pointer;
}
a { padding: 0 16px; border-radius: 999px; }
button { justify-content: center; min-width: 44px; padding: 0; border-radius: 999px; }
.menu a, .menu button { justify-content: flex-start; padding: 0 12px; border-radius: 8px; font-weight: 500; }
a:hover, button:hover { background: rgba(255, 255, 255, 0.12); }
a:focus-visible, button:focus-visible { outline: 2px solid #fff; outline-offset: -2px; }
svg { width: 16px; height: 16px; flex: none; }
`;

const icon = (paths: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const PENCIL = icon('<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>');
const MORE = icon('<circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/>');
const CLOSE = icon('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>');

function element<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Record<string, string> = {}) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

function session(key: string): { get(): boolean; set(on: boolean): void } {
  return {
    get() {
      try {
        return window.sessionStorage.getItem(key) === "1";
      } catch {
        return false;
      }
    },
    set(on) {
      try {
        if (on) window.sessionStorage.setItem(key, "1");
        else window.sessionStorage.removeItem(key);
      } catch {
        // Storage can be blocked. The button then behaves as if nothing was remembered.
      }
    },
  };
}

/**
 * Show the button when this browser is an editor's. Returns a function that removes it.
 * For a visitor it adds nothing to the page and sends no request.
 */
export function mountEditBar(options: EditBarOptions = {}): () => void {
  if (typeof window === "undefined") return () => {};
  // Inside a frame the page is being previewed in the admin, which is already the editor.
  if (window.self !== window.top) return () => {};

  const {
    adminUrl = "/admin",
    projectId,
    label = "Edit this page",
    position = "bottom-right",
    fallbackUrl,
    hintRoute,
    cookieMaxAgeSeconds,
  } = options;
  const dismissed = session(`${editHintCookieName(projectId)}_hidden`);
  const renewed = session(`${editHintCookieName(projectId)}_renewed`);
  let host: HTMLElement | null = null;

  /** A cookie set by a server is not cut to 7 days by Safari, so it must not be rewritten from script. */
  const remember = (force: boolean) => {
    if (!hintRoute) return setEditHint(projectId, cookieMaxAgeSeconds);
    if (force) setEditHint(projectId, cookieMaxAgeSeconds);
    else if (renewed.get()) return;
    renewed.set(true);
    const query = new URLSearchParams();
    if (projectId) query.set("projectId", projectId);
    if (cookieMaxAgeSeconds !== undefined) query.set("maxAge", String(cookieMaxAgeSeconds));
    const url = query.size ? `${hintRoute}?${query}` : hintRoute;
    void fetch(url, { method: "POST", credentials: "same-origin" })
      .then((response) => {
        if (!response.ok) renewed.set(false);
      })
      .catch(() => renewed.set(false));
  };

  const readFragment = () => {
    if (window.location.hash !== `#${EDIT_HINT_FRAGMENT}`) return false;
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    try {
      window.localStorage.removeItem(offKey(projectId));
    } catch {
      // Storage can be blocked; there is then nothing to clear.
    }
    dismissed.set(false);
    remember(true);
    return true;
  };

  const remove = () => {
    host?.remove();
    host = null;
  };

  const render = () => {
    remove();
    const { primary, secondary } = resolveEditTargets();
    const href = primary ? buildEditUrl(adminUrl, primary) : fallbackUrl;
    if (!href || !hasEditHint(projectId) || dismissed.get()) return;

    // A custom element name keeps the website's `div` rules away from it.
    host = document.createElement("dyrected-edit-bar");
    host.setAttribute("data-position", position);
    const root = host.attachShadow({ mode: "open" });
    const style = element("style");
    style.textContent = STYLES;

    const bar = element("div", { class: "bar" });
    const link = element("a", { href });
    link.innerHTML = PENCIL;
    link.append(label);

    const menu = element("div", { class: "menu", id: "menu" });
    menu.hidden = true;
    for (const target of secondary) {
      const item = element("a", { href: buildEditUrl(adminUrl, target) });
      item.textContent = `Edit ${target.label ?? target.global?.replace(/[-_]+/g, " ")}`;
      menu.append(item);
    }
    const turnOff = element("button", { type: "button" });
    turnOff.textContent = "Turn off edit bar";
    turnOff.addEventListener("click", () => {
      try {
        window.localStorage.setItem(offKey(projectId), "1");
      } catch {
        // Without storage, clearing the cookie below still turns it off.
      }
      clearEditHint(projectId);
      remove();
    });
    menu.append(turnOff);

    const more = element("button", { type: "button", "aria-label": "More edit options", "aria-expanded": "false", "aria-controls": "menu" });
    more.innerHTML = MORE;
    const setOpen = (open: boolean) => {
      menu.hidden = !open;
      more.setAttribute("aria-expanded", String(open));
    };
    more.addEventListener("click", () => setOpen(Boolean(menu.hidden)));
    root.addEventListener("focusout", (event) => {
      const next = (event as FocusEvent).relatedTarget as Node | null;
      if (next && !root.contains(next)) setOpen(false);
    });

    const close = element("button", { type: "button", "aria-label": "Hide until you close this tab", title: "Hide until you close this tab" });
    close.innerHTML = CLOSE;
    close.addEventListener("click", () => {
      dismissed.set(true);
      remove();
    });

    bar.append(link, more, close);
    // The menu comes after the bar so Tab moves from "More" into it.
    root.append(style, bar, menu);
    document.body.append(host);
  };

  // A tap outside closes the menu; Safari does not move focus to the tapped element.
  const onPointerDown = (event: Event) => {
    if (!host || event.composedPath().includes(host)) return;
    const menu = host.shadowRoot?.querySelector<HTMLElement>(".menu");
    if (menu) menu.hidden = true;
    host.shadowRoot?.querySelector("[aria-expanded]")?.setAttribute("aria-expanded", "false");
  };
  // On the document, because Safari does not focus a button that was clicked.
  const onKeyDown = (event: KeyboardEvent) => {
    const menu = host?.shadowRoot?.querySelector<HTMLElement>(".menu");
    if (event.key !== "Escape" || !menu || menu.hidden) return;
    menu.hidden = true;
    const more = host?.shadowRoot?.querySelector<HTMLElement>("[aria-expanded]");
    more?.setAttribute("aria-expanded", "false");
    more?.focus();
  };
  const onHashChange = () => {
    if (readFragment()) render();
  };

  if (!readFragment() && hasEditHint(projectId)) remember(false);
  const unsubscribe = subscribeEditTargets(render);
  window.addEventListener("hashchange", onHashChange);
  document.addEventListener("pointerdown", onPointerDown);
  document.addEventListener("keydown", onKeyDown);
  render();

  return () => {
    unsubscribe();
    window.removeEventListener("hashchange", onHashChange);
    document.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("keydown", onKeyDown);
    remove();
  };
}
