---
"@dyrected/core": patch
---

Add optional `runWhen` precondition (`{ collection, where? }`) on `TaskConfig` and check it before claiming locks or invoking handlers on scheduled runs (`reason: "idle"`), so both self-hosted runners and Cloud can skip empty queue sweeps.
