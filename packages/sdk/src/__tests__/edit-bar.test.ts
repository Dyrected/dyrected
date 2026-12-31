// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildEditUrl,
  editHintCookie,
  hasEditHint,
  mountEditBar,
  registerEditTarget,
  resolveEditTargets,
  setEditHint,
  withEditHintFragment,
  editHintCookieFromQuery,
} from "../edit-bar";

const bar = () => document.querySelector("dyrected-edit-bar");
const inBar = <T extends Element>(selector: string) => bar()?.shadowRoot?.querySelector<T>(selector) ?? null;
const href = () => inBar<HTMLAnchorElement>(".bar a")?.getAttribute("href");

const cleanups: Array<() => void> = [];
const mount = (options = {}) => cleanups.push(mountEditBar(options));
const declare = (target: Parameters<typeof registerEditTarget>[0]) => {
  const remove = registerEditTarget(target);
  cleanups.push(remove);
  return remove;
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
});

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  for (const part of document.cookie.split(";")) document.cookie = `${part.split("=")[0]!.trim()}=; Max-Age=0; Path=/`;
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
});

describe("edit links", () => {
  it("opens the document editor with the preview, after the admin's #", () => {
    expect(buildEditUrl("/admin/", { collection: "pages", id: 7 })).toBe("/admin#/collections/pages/7/edit?view=preview");
    expect(buildEditUrl("https://p.dyrected.app/admin", { global: "header" })).toBe(
      "https://p.dyrected.app/admin#/globals/header/edit?view=preview",
    );
    expect(buildEditUrl("/", { collection: "pages", id: "a/b" })).toBe("/#/collections/pages/a%2Fb/edit?view=preview");
  });

  it("prefers a document over a global, and keeps the globals for the menu", () => {
    declare({ global: "header" });
    declare({ collection: "pages", id: "1" });
    expect(resolveEditTargets()).toEqual({
      primary: { collection: "pages", id: "1" },
      secondary: [{ global: "header", label: undefined }],
    });
  });

  it("ignores a declaration with nothing to open", () => {
    declare({ collection: "pages" });
    expect(resolveEditTargets().primary).toBeNull();
  });
});

describe("the hint cookie", () => {
  it("is named per project and capped at the browser's limit", () => {
    expect(editHintCookie("shop 1", 10 ** 9, true)).toBe(
      "dy_edit_hint_shop_1=1; Path=/; Max-Age=34560000; SameSite=Lax; Secure",
    );
    setEditHint("a");
    expect(hasEditHint("a")).toBe(true);
    expect(hasEditHint("b")).toBe(false);
  });

  it("leaves a link that already has a fragment alone", () => {
    expect(withEditHintFragment("https://x.test/")).toBe("https://x.test/#dy-edit");
    expect(withEditHintFragment("https://x.test/#top")).toBe("https://x.test/#top");
  });
});

describe("the button", () => {
  it("adds nothing and sends nothing for a visitor", () => {
    declare({ collection: "pages", id: "1" });
    mount({ hintRoute: "/hint" });
    expect(bar()).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("learns an editor from the fragment and removes it from the address", () => {
    window.history.replaceState(null, "", "/about?x=1#dy-edit");
    declare({ collection: "pages", id: "1" });
    mount();
    expect(hasEditHint()).toBe(true);
    expect(window.location.hash).toBe("");
    expect(window.location.search).toBe("?x=1");
    expect(href()).toBe("/admin#/collections/pages/1/edit?view=preview");
  });

  it("follows the page as targets come and go", () => {
    setEditHint();
    mount();
    expect(bar()).toBeNull();
    const remove = declare({ collection: "pages", id: "1" });
    expect(href()).toContain("/pages/1/");
    remove();
    expect(bar()).toBeNull();
  });

  it("uses fallbackUrl on a page with no target", () => {
    setEditHint();
    mount({ fallbackUrl: "/admin" });
    expect(href()).toBe("/admin");
  });

  it("stays hidden for the tab once dismissed", () => {
    setEditHint();
    declare({ collection: "pages", id: "1" });
    mount();
    inBar<HTMLButtonElement>('[title="Hide until you close this tab"]')!.click();
    expect(bar()).toBeNull();
    declare({ collection: "pages", id: "2" });
    expect(bar()).toBeNull();
    expect(hasEditHint()).toBe(true);
  });

  it("forgets the editor when turned off", () => {
    setEditHint();
    declare({ collection: "pages", id: "1" });
    declare({ global: "header" });
    mount();
    const items = [...bar()!.shadowRoot!.querySelectorAll(".menu > *")];
    expect(items.map((item) => item.textContent)).toEqual(["Edit header", "Turn off edit bar"]);
    (items[1] as HTMLButtonElement).click();
    expect(bar()).toBeNull();
    expect(hasEditHint()).toBe(false);
  });

  it("asks the server to keep the cookie once per tab, only for an editor", () => {
    setEditHint();
    mount({ hintRoute: "/hint" });
    mount({ hintRoute: "/hint" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("shared targets", () => {
  it("never makes a shared global the page's own editor", () => {
    const stop = [registerEditTarget({ global: "header" }), registerEditTarget({ global: "header", shared: true })];
    expect(resolveEditTargets()).toMatchObject({ primary: null, secondary: [{ global: "header" }] });
    stop.push(registerEditTarget({ global: "homepage" }));
    expect(resolveEditTargets()).toMatchObject({ primary: { global: "homepage" }, secondary: [{ global: "header" }] });
    stop.forEach((unregister) => unregister());
  });
});

describe("editHintCookieFromQuery", () => {
  it("uses the project and lifetime the button sent", () => {
    const cookie = editHintCookieFromQuery(new URLSearchParams("projectId=abc&maxAge=86400"), "env", true);
    expect(cookie).toContain("dy_edit_hint_abc=1");
    expect(cookie).toContain("Max-Age=86400");
  });

  it("falls back to the server's project and the default lifetime", () => {
    const cookie = editHintCookieFromQuery(new URLSearchParams("maxAge=soon"), "env", false);
    expect(cookie).toContain("dy_edit_hint_env=1");
    expect(cookie).toContain("Max-Age=31536000");
  });
});
