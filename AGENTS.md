The goal is to always write production ready code, avoid patches unless there is absolutely no other way.

React state/effect safety:

- Do not call setState during render. Move route/page resets and other synchronization into guarded effects or event handlers.
- Do not mirror props into state unless the component needs a local draft. Prefer deriving values during render or with useMemo.
- Effects that set state must synchronize with an external system or a route/key transition, use stable dependencies, and guard no-op updates:

```ts
useEffect(() => {
  const next = readExternalValue()
  setState((prev) => isEqual(prev, next) ? prev : next)
}, [stableKey])
```

- Async effects must protect against stale results:

```ts
useEffect(() => {
  let cancelled = false
  load().then((next) => {
    if (cancelled) return
    setState((prev) => isEqual(prev, next) ? prev : next)
  })
  return () => { cancelled = true }
}, [stableKey])
```

- Do not put freshly-created objects, arrays, or callbacks in effect dependencies. Memoize them, move them inside the effect, or depend on primitive keys.
- When a state update can be repeated by navigation, polling, preferences, subscriptions, or storage events, use a functional setter and return the previous value when nothing changed.

Features and developer experience:

- A feature is not finished until it has docs, a skill reference (in `packages/knowledge/src/skill`) and, where something can be misconfigured, a `doctor` check.
- Test anything that runs on Cloud in the sandbox, not only in Node.
- Make every error message name the setting or command that fixes it.
- Check a new plugin page or nav entry on a Cloud-style per-request config, not only on a static one.

Documentation voice:

- For Dyrected docs, default to a friendly practical instructor voice: warm, direct, and task-oriented.
- Write like a helpful peer who has already solved the problem and is guiding the reader through it.
- Assume the reader is capable but may be new to Dyrected or unsure about the next step.
- Prefer small sequential steps, plain English, visible outcomes, and short explanations after code blocks.
- Use reassurance sparingly but deliberately around likely confusion points, especially in getting-started and setup flows.
- Prioritize concrete working guidance over abstract theory; explain why a step exists before expanding into options.
- Keep the tone human and confidence-building, but do not become chatty, cute, or promotional.
- For docs work, consult `apps/docs/DOCS_PHILOSOPHY.md` and follow its voice and structure guidance in addition to these repo-wide rules.
- Use the docs philosopy when writing JSON docs too. and all interfaces must be well document for the dev that will use it in consumer applications.

Always use `/api-doc-hitl` skill when writing documentation in apps/docs

Testing and visual screenshots:

- Run unit tests non-interactively with `vitest run` (for example `pnpm --filter @dyrected/admin exec vitest run <path>`), and run `pnpm --filter @dyrected/admin exec tsc --noEmit`. Rebuild `@dyrected/core` (`pnpm --filter @dyrected/core build`) before testing admin changes that depend on core types or exports.
- Never assume UI changes look right from unit tests alone—capture and inspect real screenshots at both desktop (`1280x900`) and mobile (`390x844`) widths, including any opened drawers or modals.
- To take screenshots without adding Playwright to the repo, install `playwright-core` into a temporary/scratch directory with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` and launch the system Chrome via `chromium.launch({ channel: "chrome", headless: true })`.
- When screenshotting admin components directly via a temporary Vite preview (rather than a running app), import `packages/admin/dist/admin.css` (built via `pnpm --filter @dyrected/admin build`), wrap the root container in `.dy-admin-ui`, and keep the preview files in the conversation scratch directory rather than committing them.
- Always open and inspect every captured PNG with your file-reading tool before replying so clipping, overflow, missing styles, or truncated headers are caught and fixed first.


Skills to use
- ui-consistency: finding-patterns before changing any screen, then implementing, then
  verifying. Follow how the admin already builds things.
- ui-ux-behaves: ui-ux-dialog for import, ui-ux-table for Trash and row actions,
  ui-ux-passive for status and notices, ui-ux-form for inputs.
- unslop-anything: review the screens you changed, last. Show me the findings before
  fixing anything extra.
- humanizer: run it on any new or changed interface text.