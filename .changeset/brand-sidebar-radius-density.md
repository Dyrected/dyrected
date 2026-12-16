---
"@dyrected/core": minor
"@dyrected/admin": minor
---

Let brands carry their second colour and shape the admin, and warn about colours that will not work.

- `admin.branding.sidebar` (`"neutral"`, `"tinted"`, `"brand"`): the sidebar can use the accent colour as its background, with white or near-black text chosen automatically and the shade adjusted to stay readable. The active menu item keeps the primary colour, giving a neutral page, a branded sidebar and a primary for actions. When primary and accent are the same, the active item switches to the text colour.
- `admin.branding.radius` (`"none"` to `"xl"`, or any CSS length) and `admin.branding.density` (`"compact"`, `"comfortable"`, `"spacious"`). Density scales the padding of table rows, sidebar items and cards.
- Branding checks join the configuration diagnostics shown in **Needs attention**: unreadable colour values and primary colours that blend into the page, and unknown `radius`, `density` or `sidebar` values. They are warnings, not errors.
- Neutral surfaces now follow the accent when only an accent is configured, so no violet or lime greys remain.
- Selected cells in rich-text tables use the accent colour instead of a fixed periwinkle.
- The colour helpers (`parseHsl`, `contrastRatio`, `pickLinkColor`, `sidebarTokens` and others) are exported from `@dyrected/core`.
- Dashboard items no longer link to the Setup page when it is switched off.
- The page, cards, pop-ups and text colours take a faint tint of the brand hue (saturation capped at 12% in light mode and 14% in dark), instead of Dyrected's lime-tinted page and charcoal. Link legibility is checked against these tinted backgrounds.
- Every corner size (`xl`, `2xl`, `3xl` as well as `sm`, `md` and `lg`) now follows `branding.radius`, so `radius: "none"` squares inputs, tables and the calendar too. At the default radius the sizes are unchanged.
- The brand colours also apply to the sign-in, first-user and single sign-on screens.
- Text on the primary colour (button labels, the active menu item) is now chosen by measured contrast: white whenever it reaches 4.5:1, otherwise whichever of white and near-black reads better. Previously a rule of thumb about warm colours was used.
