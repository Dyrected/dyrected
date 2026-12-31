# 05 — Page card thumbnails

**Status:** On hold · **Phase:** Later · **Index:** [README](README.md)

Visual cards help editors recognise "Home" or "Pricing". The first draft is in [archive/original-draft.md](archive/original-draft.md), section 8.

**Why on hold:** it does not help with the problem until editors are already in the CMS. The decisions below stand if it is picked up.

## Decided

- **Take the screenshot when the editor saves**, from the Live Preview that is already open.
- **No browser to install.** No Puppeteer, Playwright or Chromium, and no screenshot service.
- Keep only the latest thumbnail per page.
- Build on the existing cards view.
- Keep thumbnails out of the editor's media library, and serve them with the document's read access, not as public files.

## How it works

1. The editor saves. The admin asks the preview frame for a picture.
2. A small helper in `@dyrected/sdk`, running inside the site's page, draws it with a lightweight library such as `modern-screenshot`. The admin cannot do this itself when the site is on a different origin, because the browser blocks it from reading inside the frame.
3. The admin uploads the small image (WebP, 640px wide) and replaces the old one.

Saving never waits for the picture or fails because of it. A save with no preview open, or through the API or MCP, keeps the old thumbnail.

A saved draft can appear in the picture, so a thumbnail is readable only by people who can read that document.

## What a card shows

The first of these that exists:

1. The screenshot taken on save.
2. The page's social image (`seo.image`, added by `@dyrected/plugin-seo`). It covers new pages and pages created through the API or MCP. The site-wide default social image is not used, because every card would look the same.
3. A plain card with the title and status.

There is no live iframe fallback. Loading a full page in every card is slow and can count as visits in analytics.

## Settle before building

- [ ] **Capture quality.** Try it on three real sites. Images from other origins without CORS, video and canvas may come out blank.
- [ ] **Opt-in.** Making cards the default for every collection with `previewUrl` changes existing projects on upgrade. Suggested: opt-in.

## Success criteria

| Outcome | Target | How to measure |
| --- | --- | --- |
| Editors recognise pages from the cards | 4 of 5 pick the right page on the first try | Watch 5 non-developers find named pages |
| Saving stays fast | No noticeable delay: Save finishes within 100 ms of its time without capture | Time saves with capture on and off |
| Pictures are usable | At least 90% of pages saved with the preview open get a picture that is not blank or broken | Save pages on three real sites and check each card |
