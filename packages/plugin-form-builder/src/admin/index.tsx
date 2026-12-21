import { useCallback, useEffect, useState } from "react";
import type { KeyboardEvent } from "react";
import { useAdminClient } from "@dyrected/react";
import type { AdminComponents } from "@dyrected/react";
import { FormsTab } from "./builder/index.js";
import { Badge, Notice, Styles, helpText, theme } from "./kit.js";
import { FORMS, loadSetup, type Doc, type Setup } from "./lib/data.js";
import { SubmissionsTab } from "./submissions/index.js";

type Tab = "forms" | "submissions";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "forms", label: "Forms" },
  { id: "submissions", label: "Submissions" },
];

function readTab(): Tab {
  if (typeof window === "undefined") return "forms";
  const value = new URLSearchParams(window.location.search).get("tab");
  return value === "submissions" ? "submissions" : "forms";
}

function writeTab(tab: Tab) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (tab === "forms") url.searchParams.delete("tab");
  else url.searchParams.set("tab", tab);
  window.history.replaceState(window.history.state, "", url);
}

/**
 * The Form Builder admin page: a visual drag-and-drop editor for creating forms and a table for reviewing,
 * filtering, updating, and exporting submissions.
 */
export function FormsCenter() {
  const client = useAdminClient() as any;
  const [tab, setTabState] = useState<Tab>(readTab);
  const [setup, setSetup] = useState<Setup | undefined>();
  const [forms, setForms] = useState<Doc[]>([]);
  const [submissionsFormId, setSubmissionsFormId] = useState<string | undefined>();
  const [failed, setFailed] = useState("");
  const [reload, setReload] = useState(0);

  const setTab = useCallback((next: Tab) => {
    setTabState(next);
    writeTab(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      loadSetup(client),
      client.find(FORMS, { limit: 100, sort: "name", depth: 0 }),
    ]).then(
      ([nextSetup, formsResult]) => {
        if (cancelled) return;
        setFailed("");
        setSetup(nextSetup);
        setForms(formsResult?.docs ?? []);
      },
      (error: Error) => {
        if (!cancelled) setFailed(error.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, reload]);

  const handleViewSubmissions = useCallback(
    (formId: string) => {
      setSubmissionsFormId(formId);
      setTab("submissions");
    },
    [setTab],
  );

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = TABS.findIndex((entry) => entry.id === tab);
    const next =
      event.key === "ArrowRight"
        ? index + 1
        : event.key === "ArrowLeft"
          ? index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? TABS.length - 1
              : undefined;
    if (next === undefined) return;
    event.preventDefault();
    const target = TABS[(next + TABS.length) % TABS.length]!;
    setTab(target.id);
    requestAnimationFrame(() => document.getElementById(`fb-tab-${target.id}`)?.focus());
  }

  if (failed && !setup) return <Notice tone="bad">Could not load forms: {failed}</Notice>;
  if (!setup) {
    return (
      <>
        <Styles />
        <p role="status" style={helpText}>
          Loading forms…
        </p>
      </>
    );
  }

  return (
    <div className="fb-root">
      <Styles />
      <div
        role="tablist"
        aria-label="Form Builder"
        onKeyDown={onKeyDown}
        style={{ display: "flex", gap: 4, borderBottom: `1px solid ${theme.border}` }}
      >
        {TABS.map((entry) => {
          const active = tab === entry.id;
          return (
            <button
              key={entry.id}
              id={`fb-tab-${entry.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="fb-panel"
              tabIndex={active ? 0 : -1}
              onClick={() => setTab(entry.id)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 14px",
                fontSize: 14,
                fontWeight: active ? 600 : 500,
                background: "transparent",
                border: "none",
                borderBottom: active ? `2px solid ${theme.primary}` : "2px solid transparent",
                color: active ? theme.cardText : theme.mutedText,
                cursor: "pointer",
              }}
            >
              {entry.label}
              {entry.id === "forms" && forms.length > 0 && <Badge tone="neutral">{forms.length}</Badge>}
            </button>
          );
        })}
      </div>

      <div id="fb-panel" role="tabpanel" aria-labelledby={`fb-tab-${tab}`}>
        {tab === "forms" ? (
          <FormsTab
            client={client}
            setup={setup}
            forms={forms}
            onFormsChanged={() => setReload((count) => count + 1)}
            onViewSubmissions={handleViewSubmissions}
          />
        ) : (
          <SubmissionsTab client={client} setup={setup} forms={forms} initialFormId={submissionsFormId} />
        )}
      </div>
    </div>
  );
}

/** Register with `<DyrectedAdmin components={mergeAdminComponents(formBuilderAdmin, myComponents)} />`. */
const components = {
  pages: { "form-builder.center": FormsCenter },
} satisfies AdminComponents;

export default components;
