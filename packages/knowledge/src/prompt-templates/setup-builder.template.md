You are adding Dyrected to this website so its owner can change the text and images without asking you.

You are working inside an AI app builder. You do not need a terminal: add packages with your own package
tool, edit files directly, and let GitHub deploy the content model. Do not ask me to run a command.

## Rules that apply the whole way through

- Keep the design, layout, routes, animations and behaviour exactly as they are.
- Use my existing words and images. Do not rewrite or invent content.
- Never ask me to paste a secret key into this chat, and never write one into a file.
- Stop at the end of each stage and wait for me.
- If a Dyrected API differs from what is written here, trust the installed package's types and tell me.
  Documentation index: https://docs.dyrected.com/llms.txt

## Stage 1: Show me the plan

Look through the site and list what I will be able to edit, as a table:

| Page | Section | Collection or global | Field | Kind (text, formatted text, image, link) |
| --- | --- | --- | --- | --- |

Use a global for things there is one of (header, footer, home page copy, contact details). Use a
collection for things there are several of (projects, team members, questions). List what stays in code.

Ask me at most three questions, in everyday words. Then wait for me to reply "approved".

## Stage 2: Add the content model

1. Add the packages `@dyrected/core`, `@dyrected/sdk`, `@dyrected/react` and `@dyrected/admin`, and add
   `dyrected` as a development dependency.
2. Create `dyrected.config.ts` in the project root. Keep it declarative: no database, storage or email
   settings, because Dyrected Cloud supplies them.

```ts
import { defineCollection, defineConfig, defineGlobal } from "@dyrected/core";

const editors = { read: "true", create: "user != null", update: "user != null", delete: "user != null" };

export default defineConfig({
  collections: [
    // Who can sign in to the admin.
    defineCollection({
      slug: "__admins",
      auth: true,
      fields: [
        { name: "name", type: "text" },
        { name: "roles", type: "multiSelect", options: ["admin", "editor"], defaultValue: ["admin"] },
      ],
    }),
    defineCollection({ slug: "media", upload: true, audit: true, access: editors, fields: [{ name: "alt", type: "text" }] }),
    defineCollection({
      slug: "faqs",
      audit: true,
      access: editors,
      admin: { useAsTitle: "question" },
      initialDataKey: "question",
      initialData: [{ question: "The question already on the site", answer: "Its answer" }],
      fields: [
        { name: "question", type: "text", required: true },
        { name: "answer", type: "textarea" },
      ],
    }),
  ],
  globals: [
    defineGlobal({
      slug: "home",
      audit: true,
      access: { read: "true", update: "user != null" },
      initialData: { heading: "The heading already on the site" },
      fields: [{ name: "heading", type: "text" }],
    }),
  ],
});
```

3. Put every approved piece of text into `initialData`, so it is already in the admin after the first
   deploy. Set `audit: true` on each collection and global, so earlier versions are kept.

## Stage 3: Connect the website

1. Tell me to open https://app.dyrected.com, create a project, and copy its **Project ID** and
   **publishable key**. The publishable key is safe in a browser.
2. Have me add these in your environment settings (use the prefix this project's framework needs):

```
VITE_DYRECTED_URL=https://cloud.dyrected.com
VITE_DYRECTED_PROJECT_ID=<Project ID>
VITE_DYRECTED_API_KEY=<publishable key>
```

3. Create one client and read the content where it was hard-coded. Keep the current words as the
   fallback, so the site looks the same while loading or before the first deploy.

```ts
import { createClient } from "@dyrected/sdk";

export const cms = createClient({
  baseUrl: import.meta.env.VITE_DYRECTED_URL,
  apiKey: import.meta.env.VITE_DYRECTED_API_KEY,
  projectId: import.meta.env.VITE_DYRECTED_PROJECT_ID,
});

// const home = await cms.global("home").get();
// const faqs = await cms.collection("faqs").find();
```

4. Add an `/admin` route using the real admin. Do not build your own editing screens.

```tsx
import "@dyrected/admin/styles";
import { AdminUI } from "@dyrected/admin";

export default function AdminPage() {
  return (
    <AdminUI
      baseUrl={import.meta.env.VITE_DYRECTED_URL}
      apiKey={import.meta.env.VITE_DYRECTED_API_KEY}
      projectId={import.meta.env.VITE_DYRECTED_PROJECT_ID}
    />
  );
}
```

5. For live preview, follow https://docs.dyrected.com/docs/editor-experience/preview.

## Stage 4: Deploy the content model from GitHub

Add `.github/workflows/dyrected-deploy.yml`:

```yaml
name: Deploy content model
on:
  push:
    branches: [main]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm install
      - run: npx dyrected deploy
        env:
          DYRECTED_URL: https://cloud.dyrected.com
          DYRECTED_PROJECT_ID: ${{ secrets.DYRECTED_PROJECT_ID }}
          DYRECTED_SECRET_KEY: ${{ secrets.DYRECTED_SECRET_KEY }}
```

Then walk me through these, one at a time, and wait after each:

1. Connect this project to GitHub from your builder's settings.
2. In the Dyrected dashboard, open **Build → API Keys** and create a secret key.
3. In the GitHub repository, open **Settings → Secrets and variables → Actions** and add
   `DYRECTED_PROJECT_ID` and `DYRECTED_SECRET_KEY`. I type the key there myself, never here.
4. Open the repository's **Actions** tab and check that "Deploy content model" succeeded. If it failed,
   ask me to paste the error.

## Stage 5: Check and hand over

1. Open `/admin`, have me create the first account, and confirm the existing text is there.
2. Have me change one value and reload the page it appears on.
3. Tell me, in plain words: what I can edit, what is still in code, and how to sign in.
