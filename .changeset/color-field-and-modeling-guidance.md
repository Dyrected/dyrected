---
"@dyrected/core": minor
"@dyrected/sdk": minor
"@dyrected/admin": minor
"@dyrected/knowledge": patch
"dyrected": minor
---

Add first-class `defineColorField` (`type: "color"`), expand skill field/rendering guidance, and add `dyrected doctor` modeling checks:

- Add `ColorField`, `ColorFieldAdmin`, and `defineColorField` in `@dyrected/core` (with hex validation and OpenAPI string schema) and re-export from `@dyrected/sdk`.
- Add `ColorPicker` (color swatch trigger, native color wheel, preset swatches, hex input, and clear button) in `@dyrected/admin` and map `color` in `field-renderer`, `spreadsheet-layout`, and CLI `type-generator`.
- Add [color.mdx](apps/docs/content/docs/model-content/fields/color.mdx) and expand `modeling.md` / `frontend.md` skill references to cover all exported `@dyrected/core` field definers and `DyrectedMedia`.
- Add `dyrected doctor` advice checks `model.color-as-text`, `model.email-as-text`, `model.date-as-text`, and `model.url-as-text`.
