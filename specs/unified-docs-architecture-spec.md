# Unified Docs Architecture Specification (Cloud-First, No Runtime Split)

**Document Version:** 0.1.0 (Draft)
**Status:** Proposed
**Applies to:** `apps/docs`
**Related Specs:**

- [Unified Schema Storage & Single Deploy Path](../../dyrected-pro/specs/unified-schema-storage-and-deploy-spec.md)
- [HTTP Endpoints & Webhooks](../../dyrected-pro/specs/http-endpoints-and-webhooks-spec.md)
- [Platform Build Order Roadmap](../../dyrected-pro/specs/platform-build-order-roadmap.md)

---

## 1. Why Change

`apps/docs` currently splits content across `runtime: cloud | self-hosted | shared | variant`, `runtimeGroup`, and `runtimeDefault` frontmatter (227 occurrences across `apps/docs/content/docs/`), plus pages like `choose-a-runtime.mdx` and `cloud-vs-self-hosted.mdx` that present Cloud and self-hosted as two substantially different platforms.

Actual scope measured in `apps/docs/content/docs/`:

- `runtime: cloud`: **12 pages**
- `runtime: self-hosted`: **28 pages**
- `runtime: shared`: **32 pages**
- `runtime: variant`: **29 pages**
- Files mentioning outdated claims (`arbitrary TypeScript hooks`, `does not allow`, `cloud-safe hooks`, `sync-schema`, `schema/sync`, `Coming soon`): **20 files**

That means a **full rewrite is unnecessary**. Most docs (fields, rich text, SDK, REST API, operational views, recipes, reference) are already hosting-agnostic and stay intact. What we need is a **targeted cleanup**:

- **Feature parity has largely converged.** Dyrected Cloud now runs bundled TypeScript hooks, access rules, tasks/cron, custom admin components, plugins (`definePlugin`), and signed webhook endpoints (`defineEndpoint()` at `/api/webhooks/<name>`) inside pooled V8 isolates (`isolated-vm`).
- **Statements like *"Cloud does not allow arbitrary TypeScript hooks or custom endpoints"* are now false** and actively mislead readers.
- **Maintaining parallel runtime versions of pages** duplicates effort, creates stale copy, and forces readers to choose a "runtime" before they even understand Dyrected.

---

## 2. The New Mental Model

There is **one Dyrected**.

- **Main docs assume Dyrected Cloud by default** — zero runtime selector, zero `choose-a-runtime` gate, one unified guide per feature.
- **Self-hosting is a hosting choice, not a separate platform.** Cover it with:
  1. A small, focused **Self-Hosting** section (3–5 pages): when to self-host, running Dyrected inside your app, database & storage adapters, migrations/deploying, and environment/security basics.
  2. Short, inline **"Self-hosted"** notes or collapsible sections *only* on pages where behavior genuinely differs (see §4).

---

## 3. Concrete Changes in `apps/docs`

### 3.1 Retire the Runtime Selector & Frontmatter

- Remove `runtime`, `runtimeGroup`, and `runtimeDefault` from MDX frontmatter and `meta.json` files.
- Remove or simplify the runtime switcher UI component in `apps/docs` so every page has one canonical URL and one version of the content.
- Merge duplicate pages that only existed to separate Cloud vs. self-hosted versions.

### 3.2 Restructure `start-here/`

- Replace `choose-a-runtime.mdx` with a short, direct onboarding flow starting from **What is Dyrected → Installation (Cloud-first via `npx dyrected deploy`)**.
- Rewrite `cloud-vs-self-hosted.mdx` (or rename to `hosting-options.mdx` with a redirect) to reflect actual current capabilities:
  - **Same across both:** collections/globals, fields, relationships, access rules, admin UI, custom components/forms/views/pages, plugins, SDK/REST API, TypeScript hooks & tasks, and `/api/webhooks/<name>` endpoints.
  - **Actual difference:** where code runs and who owns the infrastructure.
    - **Cloud (default):** Managed DB/storage/auth/hosting. Bundled hooks, tasks, and webhook endpoints run in a sandboxed V8 isolate with resource limits, declared secrets, and no direct Node/filesystem access.
    - **Self-hosted:** Runs inside your own Node server. You choose the DB/storage adapters, manage deployments/migrations, and can mount unrestricted custom server routes or call internal Node libraries directly.

### 3.3 Single Deploy Path in Docs

- Document **`npx dyrected deploy`** as the primary and canonical way to push config, schema, hooks, tasks, components, and endpoints to Dyrected Cloud.
- Tell users to add `.dyrected` to their `.gitignore` (deploy builds write local bundle artifacts under `.dyrected/`).
- Mark `npx dyrected sync-schema` as deprecated in `reference/cli.mdx` and remove it from getting-started guides.
- Document how dashboard-installed plugins compose cleanly on top of deployed config (never overwritten by `deploy`).

### 3.4 Fix Outdated Capability Claims (Exact Audit List)

Audit and remove/update every occurrence of:

- *"Cloud does not allow arbitrary TypeScript hooks"*
- *"Cloud does not allow custom endpoints"*
- *"Cloud-safe hooks are only Jexl expressions"*
- *"Webhooks: Coming soon on Cloud"*
- *"Use `schema/sync`"* (replace with `npx dyrected deploy`)

Exact files flagged by search in `apps/docs/content/docs/` (20 total):

**Start Here**
- [ ] `apps/docs/content/docs/start-here/what-is-dyrected.mdx`
- [ ] `apps/docs/content/docs/start-here/cloud-vs-self-hosted.mdx`
- [ ] `apps/docs/content/docs/start-here/use-cases.mdx`
- [ ] `apps/docs/content/docs/start-here/changelog.mdx` *(leave historical entries intact unless factually misleading)*

**Framework Guides (Next.js, Nuxt, React, Vue)**
- [ ] `apps/docs/content/docs/guides/nextjs/installing-dyrected.mdx`
- [ ] `apps/docs/content/docs/guides/nextjs/defining-a-schema.mdx`
- [ ] `apps/docs/content/docs/guides/nuxt/installing-dyrected.mdx`
- [ ] `apps/docs/content/docs/guides/nuxt/defining-a-schema.mdx`
- [ ] `apps/docs/content/docs/guides/react/installing-dyrected.mdx`
- [ ] `apps/docs/content/docs/guides/react/defining-a-schema.mdx`
- [ ] `apps/docs/content/docs/guides/vue/installing-dyrected.mdx`
- [ ] `apps/docs/content/docs/guides/vue/defining-a-schema.mdx`

**Content Rules, API, Deployment & Reference**
- [ ] `apps/docs/content/docs/model-content/content-rules/access-control/overview.mdx`
- [ ] `apps/docs/content/docs/deliver-content/server-api.mdx`
- [ ] `apps/docs/content/docs/deployment-and-operations/production/deployment.mdx`
- [ ] `apps/docs/content/docs/deployment-and-operations/production/building-without-a-db-connection.mdx`
- [ ] `apps/docs/content/docs/reference/cli.mdx`

**Examples**
- [ ] `apps/docs/content/docs/examples-and-recipes/examples/booking.mdx`
- [ ] `apps/docs/content/docs/examples-and-recipes/examples/ecommerce.mdx`
- [ ] `apps/docs/content/docs/examples-and-recipes/examples/knowledge-base.mdx`

---

## 4. Where Inline "Self-hosted" Sections Belong

Only add a short **Self-hosted** note/section on pages where developers actually need to know something different:

- **Hooks & functions:** sandboxed V8 isolate (Cloud-compatible imports, declared secrets, resource limits) vs. in-process Node execution.
- **Endpoints & webhooks:** `/api/webhooks/<name>` works on both; unrestricted custom Express/Hono routes are self-hosted only.
- **Database & storage:** managed in Cloud; adapter configuration and `dyrected db:diff` / `dyrected migrate` in self-hosted.
- **Auth & deployment:** managed hosting & `npx dyrected deploy` in Cloud; embedding in Next.js/Nuxt/Node, env vars, and CI migrations in self-hosted.
- **Plugins:** one-click dashboard install + `effectiveConfigs` composition in Cloud; code-only `plugins: [...]` in `dyrected.config.ts` in self-hosted.

---

## 5. Additional Missing / Stale Docs to Cover

Found by cross-checking `platform-build-order-roadmap.md` against `apps/docs/content/docs/`:

### Stale "Not yet" section on a shipped feature
- [ ] `apps/docs/content/docs/deliver-content/webhooks.mdx` — remove/update the `## Not yet` items for `defer` (background retries) and Cloud webhook dispatch + delivery logs (M15 is merged in Cloud).

### Missing Cloud operational pages (`deployment-and-operations/cloud/`)
Currently only `overview.mdx` and `custom-components.mdx` exist. Add:
- [ ] **Deployments & rollback** — `npx dyrected deploy`, `dyrected bundle`, content-addressed versions, rollback, and `PLUGIN_CONFLICT`.
- [ ] **Dashboard plugins & composition** — how dashboard-installed plugins layer on top of deploys without being overwritten, `effectiveConfigs`, and exporting `plugins: [...]` back to `dyrected.config.ts`.
- [ ] **Isolate runtime, limits & function logs** — what runs in the V8 isolate, compat checks, resource limits, and inspecting `functionLogs`.
- [ ] **Secrets management** — expand `dyrected secrets` (currently mentioned in only 2 files) and link from deploy, hooks, and webhooks.

### Self-hosted / future (document only when shipped)
- [ ] **Migrations (`db:diff` / `dyrected migrate`)** — currently 0 mentions; add to the Self-Hosting section once shipped.
- [ ] **Do not document as live yet:** unified `schemas` storage / deprecating `schema/sync` (`M17`) and Cloud row-level multi-tenancy / tenant-scoped uniqueness (still draft).

---

## 6. Voice & Quality Check

Per `AGENTS.md` and `apps/docs/DOCS_PHILOSOPHY.md`:

- Write in a friendly, practical instructor voice: warm, direct, task-oriented.
- Use `/api-doc-hitl` when drafting or revising pages in `apps/docs`.
