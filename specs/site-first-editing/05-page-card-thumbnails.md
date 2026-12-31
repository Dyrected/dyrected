# 05 — Page card thumbnails

**Status:** Needs design · **Phase:** Later · **Index:** [README](README.md)

Visual cards help editors recognise "Home" or "Pricing". The first draft is in [archive/original-draft.md](archive/original-draft.md), section 8. No Chrome or Playwright in `@dyrected/core`.

## Decided

- Keep only the latest thumbnail per page.
- Build on the existing cards view.

## Settle before building

- [ ] **Opt-in.** Making cards the default for every collection with `previewUrl` changes existing projects on upgrade. Suggested: opt-in.
- [ ] **Drafts.** Capture on publish only, never on a draft save.
- [ ] **Storage.** Keep thumbnails out of the editor's media library, and respect the document's read access.
- [ ] **Provider secrets.** A screenshot service URL or key is server-only, not under `admin`.
- [ ] **Capture quality.** Try browser capture on three real sites (cross-origin images, video) before committing to it.
- [ ] **Iframe fallback cost.** Measure six live frames on a mid-range phone.
- [ ] Success measure for this spec.
