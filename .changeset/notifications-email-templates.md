---
"@dyrected/plugin-notifications": minor
"@dyrected/knowledge": patch
---

Upgrade `@dyrected/plugin-notifications` to support branded email HTML, dynamic object formatting, multiple recipients, and `__email_templates` integration:

- Preserve email-safe HTML layouts (tables, presentation attributes, sanitized inline `style`, and `http`/`https` `<img>` tags) while unwrapping full HTML documents and continuing to strip scripts, styles, event handlers, unsafe URLs, and dangerous CSS.
- Add zero-eval template filters `{{ doc.data | entries }}`, `{{ doc.data | table }}`, and `{{ doc.data | json }}` for dynamic JSON fields such as form submissions, with HTML-escaped output in HTML/rich modes and non-wrapping key cells in table layouts.
- Support multiple comma/semicolon/newline-separated or array recipients in `to` for email rules, deduplicated case-insensitively with one delivery log entry per recipient via `runRuleAll()`.
- Add explicit email `format` modes (`text`, `rich`, `html`, `template`) in both code rules and the Admin Rules editor, stop forcing or converting plain-text email rules to HTML on edit, add starter layout insertion, and add JSON field helper chips.
- Integrate with Dyrected's `__email_templates` collection (both HTML and external provider templates, including Seamailer `templateId` dispatch and `config.email.send` fallback), declare `__email_templates` read permission, and deduplicate `egress` hosts in plugin permissions.
- Update the Developer Guide tab and `@dyrected/knowledge` plugin skill reference.
