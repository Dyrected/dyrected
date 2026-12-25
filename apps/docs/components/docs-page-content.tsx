import { readFile } from "node:fs/promises";
import { DocsPage, DocsBody, DocsTitle, DocsDescription } from "fumadocs-ui/page";
import defaultMdxComponents from "fumadocs-ui/mdx";
import { Tab, Tabs } from "fumadocs-ui/components/tabs";
import { Steps, Step } from "fumadocs-ui/components/steps";
import { Accordion, Accordions } from "fumadocs-ui/components/accordion";
import { TypeTable } from "fumadocs-ui/components/type-table";
import { Files, File, Folder } from "fumadocs-ui/components/files";
import { CloudRailCard } from "@/components/cloud-promo";
import { DISCUSSIONS_URL, REPOSITORY_URL } from "@/lib/docs-links";
import { CopyPageButton } from "@/components/copy-page-button";
import { CopyPromptButton } from "@/components/copy-prompt-button";
import { Callout, Note, Warning } from "@/components/callouts";
import { Mermaid } from "@/components/mermaid";
import { RecipeExample } from "@/components/recipe-example";
import { SafeScriptTag } from "@/components/safe-script-tag";

export async function DocsPageContent({ page }: { page: any }) {
  const MDX = page.data.body;
  const rawContent = page.absolutePath
    ? await readFile(page.absolutePath, "utf-8").catch(() => "")
    : "";
  // The page's file, relative to `content/docs`.
  const sourcePath: string | undefined = page.path;

  return (
    <DocsPage
      toc={page.data.toc}
      full={page.data.full}
      lastUpdate={page.data.lastModified}
      tableOfContent={{
        footer: (
          <>
            <div className="my-4 flex flex-col items-start gap-2 border-t pt-4 text-[13px] text-fd-muted-foreground">
              {sourcePath ? (
                <a
                  href={`${REPOSITORY_URL}/edit/main/apps/docs/content/docs/${sourcePath}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-fd-primary"
                >
                  Edit this page on GitHub
                </a>
              ) : null}
              <a href={DISCUSSIONS_URL} target="_blank" rel="noreferrer" className="hover:text-fd-primary">
                Ask in Discussions
              </a>
            </div>
            <CloudRailCard />
          </>
        ),
      }}
    >
      <div className="flex items-center justify-between gap-4 mb-4">
        <div>
          <DocsTitle style={{ fontFamily: "var(--font-display, serif)", fontWeight: 500 }}>
            {page.data.title}
          </DocsTitle>
          <DocsDescription style={{ fontFamily: "var(--font-sans, sans-serif)" }}>
            {page.data.description}
          </DocsDescription>
        </div>
        <CopyPageButton content={rawContent} />
      </div>
      <DocsBody style={{ fontFamily: "var(--font-sans, sans-serif)" }}>
        <MDX
          components={{
            ...defaultMdxComponents,
            Tab,
            Tabs,
            Steps,
            Step,
            Accordion,
            Accordions,
            TypeTable,
            Files,
            File,
            Folder,
            CopyPromptButton,
            Callout,
            Note,
            Warning,
            Mermaid,
            RecipeExample,
            script: SafeScriptTag,
          }}
        />
      </DocsBody>
    </DocsPage>
  );
}
