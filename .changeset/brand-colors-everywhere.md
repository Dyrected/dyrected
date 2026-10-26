---
"@dyrected/core": minor
"@dyrected/admin": minor
---

Make the brand colors apply across the admin, and keep links readable.

- Hover and selected backgrounds, secondary buttons, muted panels, borders and helper text are now derived from the configured primary and accent colors, instead of staying on Dyrected's violet and lime tints. Installs that set no colors look exactly as before.
- Links in rich text and other accent text use a new `--link` color: the accent, then the primary, whichever is readable as text on the background. If neither is, the first is darkened (or lightened in dark mode) just enough to reach WCAG AA contrast, keeping its hue. Previously rich text links used the primary, which is neon green on the default theme.
- New optional `admin.branding.linkColor` to choose the link color explicitly. It follows the same readability rule.
- `primaryColor` and `accentColor` now also accept `hsl(...)` values, which previously produced an invalid variable.
- The shared-collection icon in the sidebar follows the accent color instead of a fixed purple.
