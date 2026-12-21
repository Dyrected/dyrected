---
"@dyrected/admin": minor
---

`<DyrectedAdmin>` takes a new `componentSources` prop: a list of `{ url, integrity }` components bundles to load at run time, for hosts that serve several bundles, such as one per installed plugin. Each bundle is checked against its own integrity hash. They merge in order (a later source wins for any key two define), then `componentsUrl`, then `components`, so a project's own bundle overrides a plugin's. A bundle that fails to download or fails its check is skipped and logged, and the others still load. `componentsUrl` works as before.
