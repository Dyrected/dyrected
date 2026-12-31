---
"@dyrected/core": minor
"dyrected": minor
"@dyrected/knowledge": patch
---

AI tools now apply privacy settings at every depth, inside `object`, `array` and `blocks` fields, and can no longer filter, sort or group by a value they aren't shown. `dyrected doctor` lists collections whose personal data a tool can read in full.

Two changes in behaviour: `ai: { redact: true }` now also hides numbers and other non-text values, and a field only named like an email or phone field (such as `emailSubject`) is masked when its value looks like one.
