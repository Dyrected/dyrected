# 06 — Edit on the page

**Status:** On hold · **Phase:** Later · **Depends on:** 02 · **Index:** [README](README.md)

**Why on hold:** first watch people use specs 01 and 02. Pick this up if they struggle because they are filling in a form instead of typing on the page.

## Outcome

An editor on their own website clicks a headline and types straight into it. They never have to find the page in the admin.

## What is edited where

| Content | Where |
| --- | --- |
| Plain text and multi-line text, including inside lists, blocks and objects | On the page |
| Images and files | Panel |
| Links, choices, dates, relationships, switches | Panel |
| Adding, removing and reordering list items or blocks | Panel at first |
| Rich text | Panel at first; on the page in a later step |
| Anything the page does not show (SEO, settings) | Panel |

## How it works

**Edit this page** turns on editing where the editor is. There is **no iframe**: the editing tools load into the page as ordinary components.

1. The bar lazy-loads the editor from `@dyrected/admin`, only for an editor who starts editing. Visitors never download it.
2. The editor signs in on the website, if not already signed in.
3. The editor component holds one draft form for the document. It knows which `useDyPath` paths can be typed into.
4. Typing on the page updates that form. Clicking an image or other panel content opens the panel at that field.
5. The form's changes update the page through `useLivePreview`, without `postMessage` between windows.
6. Save, publish and workflow actions come from the same form and are shown in a small bar.

It uses the admin's form, validation and save path. There is no second editor.

## Where the sign-in lives

The editor signs in on the website itself, so browser limits on embedded pages do not apply.

The cost: the session is held by the website's page, so **other scripts on that page (analytics, chat widgets) could read it**. This is already true when the admin is embedded at `/admin` on the same site. It is new for Cloud sites whose admin is on another address. The API must also allow the website's origin.

## Saving

The bar shows what the document allows, never more:

| Document | Bar |
| --- | --- |
| Drafts on | **Save draft** and **Publish** |
| Workflow | The transitions this user may run |
| Neither | **Save**, with a clear note that it changes the live site |

It also shows whether there are unsaved changes, warns before leaving the page, shows validation errors next to the text they belong to, and respects document locking.

## Problems to solve

- [ ] **Text that isn't what's stored.** `{{ global }}` placeholders, formatted dates and numbers, truncated or split text. Typing into these would overwrite the stored value, so they open the panel.
- [ ] **The framework redrawing while typing.** The cursor must not jump. Do not push a field's own change back into it.
- [ ] **Pasting.** Plain text only.
- [ ] **Elements that do things.** Text inside links and buttons must be editable without following the link.
- [ ] **Keyboard and phone.** Input methods, undo, the on-screen keyboard, and reaching every editable text without a mouse.
- [ ] **Untagged content.** Only elements with `useDyPath` can be edited. A `doctor` or development warning should help developers find gaps.
- [ ] **Session safety.** Decide the session length on a public site, and how to sign out from the bar.
- [ ] **Server-rendered pages.** Typed text shows at once, but a new image needs the page to use `useLivePreview` or reload.
- [ ] **Read access and field access.** Fields the user cannot update are not typeable.

## Prototype first

One page, one headline, one list item, one image, in Next.js and Nuxt, with the API on a different address.

- [ ] A document editor can be loaded on its own, outside the admin's routes and layout (today it is part of the admin's edit page)
- [ ] Admin styles and the site's styles do not affect each other
- [ ] Added download size for an editor is acceptable, and zero for visitors
- [ ] Nuxt and Vue work through the existing React-in-Vue bridge
- [ ] Sign-in works on the website, including external sign-in returning to the same page
- [ ] Typing does not lose the cursor

## Success criteria

| Outcome | Target | How to measure |
| --- | --- | --- |
| Editors change text unaided | 4 of 5 people change a headline and publish in under 1 minute, starting on the website | Watch 5 non-developers |
| No lost work | No typed change is lost or saved to the wrong field | Tests for lists, blocks, redraws, errors and expired sign-in |
| Typing feels native | No cursor jumps or visible lag | Manual test on desktop and phone |

## Screenshots (`screenshots/06/`)

| Name | Must show | Compare with |
| --- | --- | --- |
| `typing` | Outlined text being typed, save bar visible | [typed-change](references/tova/typed-change-desktop.png) |
| `panel-image` | Panel open at the clicked image | [sidebar](references/tova/sidebar-desktop.png) |
| `save-bar` | Draft and publish actions | [try-desktop](references/tova/try-desktop.png) |
| `mobile` | Typing with the bar docked at the bottom | [click-to-edit-mobile](references/tova/click-to-edit-mobile.png) |
| `error` | A validation error by its text | — |

**Skills:** `ui-consistency:design` for the bar and panel, `ui-ux-form`, `ui-ux-active` (publish), `ui-ux-passive` (saving and errors).
