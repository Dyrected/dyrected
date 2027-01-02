import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { setupContent } from "../../lib/setup-content";
import { Button } from "../../components/ui/button";
import { setupSteps, type SetupModelPath, type SetupStep, type SetupStepId } from "@dyrected/sdk";
import { useDyrected } from "../../providers/dyrected-context";
import { cn } from "../../lib/utils";
import { ArrowUpRight, Check, Copy, Loader2 } from "lucide-react";
import { buildGuideUrl, buildPrompt } from "./utils";
import { isNewerVersion, useLatestRelease } from "../../hooks/use-latest-release";
import { useAdminFeatures } from "../../hooks/use-admin-features";

export interface SetupPromptConfig {
  siteName?: string;
  projectId?: string;
  siteId?: string;
  apiKey?: string;
  baseUrl?: string;
  isSelfHosted?: boolean;
  existingSite?: boolean;
  defaultTechStack?: string;
}

export interface SetupPromptProps {
  config: SetupPromptConfig;
}

type Audience = "developer" | "builder";

const AUDIENCE_KEY = "dyrected-setup-audience";
/** How often a self-hosted setup page looks for the content it is waiting for. */
const CHECK_MS = 5000;
const AI_BUILDERS = new Set(["lovable", "bolt", "other-ai"]);

const BUILDER_STEPS: SetupStep[] = [
  {
    id: "model",
    title: "Paste the prompt into your AI builder",
    body: 'Use the builder that owns the website code. Check the content list it sends back, then say "approved".',
  },
  {
    id: "install",
    title: "Let GitHub deploy your changes",
    body: "The prompt has your builder add a deploy file. Connect the builder to GitHub, then add DYRECTED_PROJECT_ID and DYRECTED_SECRET_KEY as secrets in the repository.",
  },
  { id: "check", title: "Check that it worked", body: "This confirms your content model arrived and content can be read." },
  { id: "handoff", title: "Hand over to your editor", body: "Change one thing here, check that your site shows it, then invite the person who will edit." },
];

const count = (total: number, noun: string) => `${total} ${noun}${total === 1 ? "" : "s"}`;

/** The last answer to "developer or AI app builder?", or a guess from the project's tool. */
function initialAudience(techStack?: string): Audience {
  try {
    const saved = window.localStorage.getItem(AUDIENCE_KEY);
    if (saved === "developer" || saved === "builder") return saved;
  } catch {
    // Storage can be blocked. The guess below still works.
  }
  return techStack && AI_BUILDERS.has(techStack) ? "builder" : "developer";
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="dy-inline-flex dy-items-center dy-gap-1.5 dy-rounded-lg dy-border dy-border-border dy-bg-background dy-px-3 dy-py-1.5 dy-text-xs dy-font-semibold dy-text-foreground dy-transition-colors hover:dy-bg-muted"
    >
      {copied ? <Check className="dy-h-3.5 dy-w-3.5 dy-text-primary" /> : <Copy className="dy-h-3.5 dy-w-3.5" />}
      {copied ? "Copied" : label}
    </button>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="dy-inline-flex dy-flex-wrap dy-gap-1 dy-rounded-lg dy-bg-muted dy-p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "dy-rounded-md dy-px-3 dy-py-1.5 dy-text-xs dy-font-semibold dy-transition-colors",
            value === option.value ? "dy-bg-background dy-text-foreground dy-shadow-sm" : "dy-text-muted-foreground hover:dy-text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SetupPromptUI({ config }: SetupPromptProps) {
  const { setupPrompt, systemInfo, docsUrl } = useAdminFeatures();
  const { schemas, client, user } = useDyrected();
  const queryClient = useQueryClient();
  const [audience, setAudience] = useState<Audience>(() => initialAudience(config.defaultTechStack));
  const [path, setPath] = useState<SetupModelPath>("agent");
  const [openStep, setOpenStep] = useState<SetupStepId | null>(null);
  const [check, setCheck] = useState<{ state: "idle" | "running" | "passed" | "failed"; message?: string }>({ state: "idle" });
  const projectId = config.projectId ?? config.siteId;
  // A Cloud project is always reached with its ID and key. Without them this admin belongs to a self-hosted app.
  const selfHosted = config.isSelfHosted ?? !(projectId && config.apiKey);
  const guideUrl = buildGuideUrl(config);
  const hasCredentials = !!(
    !selfHosted &&
    projectId &&
    config.apiKey &&
    config.baseUrl
  );
  // Interactive Swagger UI served by the Dyrected backend at /api/docs.
  const apiDocsUrl = config.baseUrl
    ? `${config.baseUrl.replace(/\/$/, "")}/api/docs`
    : null;
  const promptText = buildPrompt({ ...config, isSelfHosted: selfHosted }, audience);

  // A project with a content model is past installing and modelling.
  const { collections, globals, hasContent } = setupContent(schemas);

  const allSteps = audience === "builder"
    ? BUILDER_STEPS
    : setupSteps({
        backend: selfHosted ? "self-hosted" : "cloud",
        path,
        framework: config.defaultTechStack,
        projectId,
        apiKey: config.apiKey,
        apiUrl: config.baseUrl,
      });
  // A self-hosted admin is the installed app, and this page watches for its content, so neither is a step.
  const steps = selfHosted ? allSteps.filter((step) => step.id !== "install" && step.id !== "check") : allSteps;
  const handoff = steps.length;

  const waiting = selfHosted && setupPrompt && !hasContent;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => {
      // A dev server can take longer than one tick to answer, so leave a request in flight alone.
      if (document.visibilityState === "visible") {
        void queryClient.invalidateQueries({ queryKey: ["schemas"] }, { cancelRefetch: false });
      }
    }, CHECK_MS);
    return () => window.clearInterval(timer);
  }, [waiting, queryClient]);

  // The sidebar is built from its own request, so it has to hear about new content too.
  useEffect(() => {
    if (selfHosted && hasContent) void queryClient.invalidateQueries({ queryKey: ["admin-navigation"] });
  }, [selfHosted, hasContent, queryClient]);

  const people = (schemas?.collections ?? []).find((collection) => collection.slug === user?.collection && collection.auth);
  const current: SetupStepId = selfHosted
    ? hasContent ? "handoff" : "model"
    : check.state === "passed" ? "handoff" : hasContent ? "check" : steps[0].id;
  const open = openStep ?? current;
  const done = (id: SetupStepId) => (hasContent && (id === "install" || id === "model")) || (check.state === "passed" && id === "check");

  function chooseAudience(next: Audience) {
    setAudience(next);
    setOpenStep(null);
    try {
      window.localStorage.setItem(AUDIENCE_KEY, next);
    } catch {
      // Not remembered, which is all that is lost.
    }
  }

  async function runCheck() {
    setCheck({ state: "running" });
    try {
      if (!client) throw new Error("The admin is not connected to a server.");
      const model = await client.getSchemas();
      const found = setupContent(model);
      if (!found.hasContent) {
        setCheck({ state: "failed", message: "The server has no content model yet. Finish the step before this one." });
        return;
      }
      if (found.globals[0]) await client.global(found.globals[0].slug).get();
      else await client.collection(found.collections[0].slug).find({ limit: 1 });
      setCheck({ state: "passed", message: `Found ${count(found.collections.length, "collection")} and ${count(found.globals.length, "global")}, and content reads.` });
      setOpenStep(null);
    } catch (error) {
      setCheck({ state: "failed", message: error instanceof Error ? error.message : "The check could not run." });
    }
  }

  const currentVersion =
    (import.meta.env as Record<string, string | undefined>).DYRECTED_VERSION ||
    "0.0.0";
  const { data: latestRelease } = useLatestRelease({ enabled: systemInfo });
  const latestVersion = latestRelease?.version ?? null;
  const hasUpdate = latestVersion ? isNewerVersion(latestVersion, currentVersion) : false;

  // A new project came here for the steps, so version details wait below them.
  const settingUp = setupPrompt && !hasContent;
  const versionPanel = systemInfo && (
      <div className="dy-rounded-xl dy-border dy-border-border dy-bg-muted/30 dy-p-5 dy-space-y-3">
        <h2 className="dy-text-sm dy-font-semibold dy-text-foreground">
          System Info & Updates
        </h2>
        <div className="dy-flex dy-flex-col sm:dy-flex-row sm:dy-items-center dy-justify-between dy-gap-4 dy-text-xs">
          <div className="dy-space-y-1">
            <p className="dy-text-muted-foreground">
              Current version:{" "}
              <span className="dy-font-mono dy-font-semibold dy-text-foreground">
                v{currentVersion}
              </span>
            </p>
            {latestVersion && (
              <p className="dy-text-muted-foreground">
                Latest release:{" "}
                <span className="dy-font-mono dy-font-semibold dy-text-foreground">
                  v{latestVersion}
                </span>
              </p>
            )}
          </div>

          {hasUpdate ? (
            <div className="dy-flex dy-flex-col dy-items-start sm:dy-items-end dy-gap-1.5">
              <div className="dy-flex dy-items-center dy-gap-2">
                <span className="dy-inline-flex dy-items-center dy-gap-1 dy-rounded-full dy-bg-primary/10 dy-px-2.5 dy-py-0.5 dy-text-[11px] dy-font-medium dy-text-primary">
                  Update available!
                </span>
                <a
                  href="https://github.com/Dyrected/dyrected/blob/main/CHANGELOG.md"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dy-inline-flex dy-items-center dy-gap-1 dy-text-[11px] dy-text-primary dy-underline-offset-4 hover:dy-underline"
                >
                  View changelog
                  <ArrowUpRight className="dy-h-3 dy-w-3" />
                </a>
              </div>
              <p className="dy-text-muted-foreground">
                Run{" "}
                <code className="dy-bg-black/5 dark:dy-bg-white/5 dy-px-1 dy-py-0.5 dy-rounded dy-font-mono">
                  npx dyrected upgrade
                </code>{" "}
                to update.
              </p>
            </div>
          ) : (
            <span className="dy-inline-flex dy-items-center dy-gap-1 dy-rounded-full dy-bg-green-500/10 dy-px-2.5 dy-py-0.5 dy-text-[11px] dy-font-medium dy-text-green-600 dark:dy-text-green-400">
              Up to date
            </span>
          )}
        </div>
      </div>
  );

  return (
    <div className="dy-mx-auto dy-max-w-3xl dy-space-y-10 dy-px-4 dy-py-8">
      {/* Version and Updates */}
      {!settingUp && versionPanel}

      {setupPrompt && (
      <>
      {/* Header */}
      <div className="dy-space-y-3">
        <h1 className="dy-text-2xl dy-font-semibold dy-tracking-tight dy-text-foreground">
          Set up your site
        </h1>
        <p className="dy-text-sm dy-leading-6 dy-text-muted-foreground">
          Your content model (schema) is the list of editable things on your website, like pages, blog posts, headlines and images.
        </p>
        <Choice
          label="How are you building this site?"
          value={audience}
          onChange={chooseAudience}
          options={[
            { value: "developer", label: "I write the code" },
            { value: "builder", label: "I use an AI app builder" },
          ]}
        />
      </div>

      {selfHosted && handoff > 0 && (
        <div role="status" className="dy-rounded-xl dy-border dy-border-dashed dy-border-border dy-px-4 dy-py-3 dy-text-sm">
          {hasContent ? (
            <p className="dy-flex dy-items-center dy-gap-3 dy-text-foreground">
              <Check className="dy-h-4 dy-w-4 dy-shrink-0 dy-text-primary" aria-hidden="true" />
              Received{" "}
              {[collections.length && count(collections.length, "collection"), globals.length && count(globals.length, "global")]
                .filter(Boolean)
                .join(" and ")}
              .
            </p>
          ) : (
            <>
              <p className="dy-flex dy-items-center dy-gap-3 dy-text-foreground">
                <Loader2 className="dy-h-4 dy-w-4 dy-shrink-0 dy-animate-spin motion-reduce:dy-animate-none" aria-hidden="true" />
                Waiting for your content…
              </p>
              <p className="dy-mt-1 dy-pl-7 dy-text-xs dy-text-muted-foreground">
                Saved your config and nothing appears? Restart your dev server, then run{" "}
                <code className="dy-font-mono">npx dyrected doctor</code>.
              </p>
            </>
          )}
        </div>
      )}

      {/* Steps: the next one is open, the others are one line each. */}
      <ol className="dy-space-y-3">
        {steps.map((step, index) => (
          <li key={step.id} className="dy-rounded-xl dy-border dy-border-border dy-bg-card">
            <button
              type="button"
              aria-expanded={open === step.id}
              // Opening the current step is not a choice to stay on it when the work moves on.
              onClick={() => setOpenStep(step.id === current ? null : step.id)}
              className="dy-flex dy-w-full dy-items-center dy-gap-3 dy-px-4 dy-py-3 dy-text-left dy-text-sm"
            >
              <span className="dy-flex dy-h-6 dy-w-6 dy-shrink-0 dy-items-center dy-justify-center dy-rounded-full dy-bg-muted dy-text-xs dy-font-semibold dy-tabular-nums dy-text-foreground">
                {done(step.id) ? <Check className="dy-h-3.5 dy-w-3.5" aria-label="Done" /> : index + 1}
              </span>
              <span className={cn("dy-font-semibold", open === step.id ? "dy-text-foreground" : "dy-text-muted-foreground")}>
                {step.title}
              </span>
            </button>

            {open === step.id && (
              <div className="dy-space-y-3 dy-border-t dy-border-border dy-p-4">
                {audience === "developer" && step.id === "model" && (
                  <Choice<SetupModelPath>
                    label="Who makes the change?"
                    value={path}
                    onChange={setPath}
                    options={[
                      { value: "agent", label: "Ask your agent" },
                      { value: "manual", label: "Do it yourself" },
                    ]}
                  />
                )}
                <p className="dy-text-sm dy-leading-6 dy-text-muted-foreground">{step.body}</p>

                {step.code && (
                  <div className="dy-space-y-2">
                    <pre className="dy-max-h-64 dy-overflow-auto dy-whitespace-pre-wrap dy-break-words dy-rounded-lg dy-bg-muted/50 dy-p-3 dy-text-xs dy-leading-5 dy-text-foreground">
                      <code>{step.code}</code>
                    </pre>
                    <CopyButton text={step.code} label="Copy" />
                  </div>
                )}

                {audience === "builder" && step.id === "model" && (
                  <div className="dy-space-y-2">
                    <CopyButton text={promptText} label="Copy prompt" />
                    <pre className="dy-max-h-64 dy-overflow-auto dy-whitespace-pre-wrap dy-rounded-lg dy-bg-muted/50 dy-p-3 dy-text-xs dy-leading-5 dy-text-foreground">
                      <code>{promptText}</code>
                    </pre>
                    <p className="dy-text-xs dy-text-muted-foreground">
                      {hasCredentials
                        ? `Your connection details for ${config.siteName || projectId} are already in the prompt.`
                        : "The prompt asks for your connection details when it needs them."}
                    </p>
                  </div>
                )}

                {step.id === "handoff" && people && (
                  <Button asChild size="sm">
                    <Link to={`/collections/${people.slug}`} state={{ inviteEditor: true }}>
                      Invite editor
                    </Link>
                  </Button>
                )}

                {step.id === "check" && (
                  <div className="dy-space-y-2">
                    <button
                      type="button"
                      onClick={runCheck}
                      disabled={check.state === "running"}
                      className="dy-inline-flex dy-items-center dy-rounded-lg dy-bg-primary dy-px-3 dy-py-1.5 dy-text-xs dy-font-semibold dy-text-primary-foreground disabled:dy-opacity-60"
                    >
                      {check.state === "running" ? "Checking…" : "Check now"}
                    </button>
                    {check.message && (
                      <p role="status" className={cn("dy-text-sm", check.state === "failed" ? "dy-text-destructive" : "dy-text-foreground")}>
                        {check.message}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>

      {check.state === "passed" && open !== "check" && (
        <p role="status" className="dy-text-sm dy-text-muted-foreground">{check.message}</p>
      )}

      {/* Links */}
      {settingUp && versionPanel}

      <div className="dy-flex dy-flex-col dy-gap-2 sm:dy-flex-row">
        <a
          href={guideUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="dy-inline-flex dy-items-center dy-gap-1.5 dy-text-sm dy-text-muted-foreground dy-underline-offset-4 hover:dy-text-foreground hover:dy-underline"
        >
          Full guide
          <ArrowUpRight className="dy-h-3.5 dy-w-3.5" />
        </a>
        {docsUrl && (
          <>
            <span
              className="dy-hidden dy-text-muted-foreground sm:dy-inline"
              aria-hidden="true"
            >
              ·
            </span>
            <a
              href={docsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="dy-inline-flex dy-items-center dy-gap-1.5 dy-text-sm dy-text-muted-foreground dy-underline-offset-4 hover:dy-text-foreground hover:dy-underline"
            >
              Developer docs
              <ArrowUpRight className="dy-h-3.5 dy-w-3.5" />
            </a>
          </>
        )}
        {apiDocsUrl && (
          <>
            <span
              className="dy-hidden dy-text-muted-foreground sm:dy-inline"
              aria-hidden="true"
            >
              ·
            </span>
            <a
              href={apiDocsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="dy-inline-flex dy-items-center dy-gap-1.5 dy-text-sm dy-text-muted-foreground dy-underline-offset-4 hover:dy-text-foreground hover:dy-underline"
            >
              API reference (Swagger)
              <ArrowUpRight className="dy-h-3.5 dy-w-3.5" />
            </a>
          </>
        )}
      </div>
      </>
      )}
    </div>
  );
}
