import { useCallback, useEffect, useState } from "react";
import type { KeyboardEvent } from "react";
import { useAccess, useAdminClient } from "@dyrected/react";
import type { AdminComponents } from "@dyrected/react";
import { ChannelsTab } from "./tabs/channels/index.js";
import { CHANNELS, loadSetup, usableChannels, type Setup } from "./lib/data.js";
import { GuideTab } from "./tabs/guide/index.js";
import { HistoryTab } from "./tabs/activity/index.js";
import { Badge, Notice, Styles, card, heading, helpText, Button } from "./components/kit.js";
import { RulesTab } from "./tabs/rules/index.js";

type Tab = "log" | "rules" | "channels" | "guide";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "log", label: "Activity" },
  { id: "rules", label: "Rules" },
  { id: "channels", label: "Channels" },
  { id: "guide", label: "Developer guide" },
];

/** The tab lives in the address (`?tab=rules`), so a refresh or a shared link lands in the same place. */
function readTab(): Tab {
  const value = new URLSearchParams(window.location.search).get("tab");
  return TABS.some((tab) => tab.id === value) ? (value as Tab) : "log";
}

function writeTab(tab: Tab) {
  const url = new URL(window.location.href);
  if (tab === "log") url.searchParams.delete("tab");
  else url.searchParams.set("tab", tab);
  window.history.replaceState(window.history.state, "", url);
}

/**
 * The one Notifications page: a delivery log to see what was sent and, when the plugin lets admins manage
 * them, tabs to write rules and set up channels.
 */
export function NotificationsCenter() {
  const client = useAdminClient() as any;
  const { can } = useAccess();
  const [tab, setTabState] = useState<Tab>(readTab);
  const [setup, setSetup] = useState<Setup | undefined>();
  const [ruleCount, setRuleCount] = useState<number | undefined>();
  const [failed, setFailed] = useState("");
  const [reload, setReload] = useState(0);

  const setTab = useCallback((next: Tab) => {
    setTabState(next);
    writeTab(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadSetup(client).then(
      async (next) => {
        const rules = next.managed ? await client.find("notifications_rules", { limit: 1, depth: 0 }).catch(() => undefined) : undefined;
        if (cancelled) return;
        setFailed("");
        setSetup(next);
        setRuleCount(rules?.total);
      },
      (error: Error) => {
        if (!cancelled) setFailed(error.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, reload]);

  if (failed && !setup) return <Notice tone="bad">Could not load notifications: {failed}</Notice>;
  if (!setup) return (
    <>
      <Styles />
      <p role="status" style={helpText}>Loading notifications…</p>
    </>
  );

  const channels = usableChannels(setup);
  // Channels hold keys and tokens, so connecting them and reading the developer guide are for whoever may change channels.
  const canConnect = setup.managed && can("create", CHANNELS);
  const tabs = setup.managed ? TABS.filter((entry) => (entry.id === "channels" ? canConnect : entry.id === "guide" ? canConnect && setup.guide : true)) : TABS.slice(0, 1);
  const active = tabs.some((entry) => entry.id === tab) ? tab : "log";
  const firstRun = setup.managed && channels.length === 0 && ruleCount === 0;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((entry) => entry.id === active);
    const next = event.key === "ArrowRight" ? index + 1 : event.key === "ArrowLeft" ? index - 1 : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : undefined;
    if (next === undefined) return;
    event.preventDefault();
    const target = tabs[(next + tabs.length) % tabs.length]!;
    setTab(target.id);
    requestAnimationFrame(() => document.getElementById(`ntf-tab-${target.id}`)?.focus());
  }

  return (
    <div className="ntf-root">
      <Styles />
      {firstRun && (
        <section style={card} aria-labelledby="ntf-start-title">
          <h2 id="ntf-start-title" style={heading}>
            Get started
          </h2>
          {canConnect ? (
            <>
              <p style={helpText}>Three steps, and your content starts sending messages.</p>
              <ol style={{ margin: "12px 0 0", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 10, fontSize: 14 }}>
                <li>
                  <strong>Connect a channel.</strong> Pick email, Slack, Telegram, WhatsApp or a webhook.{" "}
                  <Button variant="link" onClick={() => setTab("channels")}>Go to Channels</Button>
                </li>
                <li>
                  <strong>Add a rule.</strong> Pick what should happen, and answer a couple of questions.{" "}
                  <Button variant="link" onClick={() => setTab("rules")}>Go to Rules</Button>
                </li>
                <li>
                  <strong>Watch it here.</strong> Every message and its result appears under Activity.
                </li>
              </ol>
            </>
          ) : (
            <p style={helpText}>Nothing is connected to send messages yet. Ask your developer to connect email or a chat app, and then you can add rules here.</p>
          )}
        </section>
      )}

      {tabs.length > 1 && (
        <div role="tablist" aria-label="Notifications" className="ntf-tabs" onKeyDown={onKeyDown}>
          {tabs.map((entry) => (
            <button
              key={entry.id}
              id={`ntf-tab-${entry.id}`}
              type="button"
              role="tab"
              aria-selected={active === entry.id}
              aria-controls="ntf-panel"
              tabIndex={active === entry.id ? 0 : -1}
              className="ntf-tab"
              onClick={() => setTab(entry.id)}
            >
              {entry.label}
              {entry.id === "rules" && ruleCount !== undefined && ruleCount > 0 && <Badge tone="neutral">{ruleCount}</Badge>}
              {entry.id === "channels" && channels.length > 0 && <Badge tone="neutral">{channels.length}</Badge>}
            </button>
          ))}
        </div>
      )}

      <div id="ntf-panel" role={tabs.length > 1 ? "tabpanel" : undefined} aria-labelledby={tabs.length > 1 ? `ntf-tab-${active}` : undefined} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {active === "log" && <HistoryTab channels={channels} canConnect={canConnect} onGoTo={setTab} />}
        {active === "rules" && <RulesTab setup={setup} channelsReady={channels} canConnect={canConnect} onGoToChannels={() => setTab("channels")} />}
        {active === "guide" && <GuideTab setup={setup} channels={channels} />}
        {active === "channels" && <ChannelsTab setup={setup} onChanged={() => setReload((count) => count + 1)} />}
      </div>
    </div>
  );
}

/** Register with `<DyrectedAdmin components={mergeAdminComponents(notificationsAdmin, myComponents)} />`. */
const components = {
  pages: { "notifications.center": NotificationsCenter },
} satisfies AdminComponents;

export default components;
