---
"@dyrected/admin": patch
"@dyrected/core": patch
---

A `date` field now saves the day you pick at noon UTC, such as `2026-12-26T12:00:00.000Z`, instead of midnight in the editor's time zone. Your site shows the right day with ordinary date formatting, anywhere from UTC-12 to UTC+11. Before, a date picked east of London could read as the day before. Entries saved earlier keep their stored value until someone picks the date again. `datetime` fields are unchanged.
