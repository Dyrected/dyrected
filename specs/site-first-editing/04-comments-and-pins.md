# 04 — Comments and pins

**Status:** Needs design · **Phase:** Later · **Depends on:** 03 · **Index:** [README](README.md)

Start this only if requests from spec 03 show that people need replies or pinpointing. The first draft is in [archive/original-draft.md](archive/original-draft.md), section 7.

## Intended scope

Threaded replies, comments on fields and blocks, dots in the form, and numbered pins in Live Preview.

## Settle before building

- [ ] **Block IDs.** New blocks get `blockType` but no ID. Define generation, backfill, duplicated blocks and API or MCP writes.
- [ ] **Pins on the live site.** The bar has a hint, not a session, so it cannot read or post comments cross-origin. Either keep pins in Live Preview only (suggested) or design a scoped token.
- [ ] **Message origin.** Send comments to the preview frame with an exact origin, never `"*"`.
- [ ] **Lifecycle.** What happens on delete, Trash, restore and duplicate of the parent; removed fields.
- [ ] **Replies.** Who is notified, and how a developer without an account answers.
- [ ] **Mentions.** In or out.
- [ ] Success measure for this spec.
