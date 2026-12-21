import { useEffect, useState } from "react";
import { useAdminClient } from "@dyrected/react";
import type { AdminFieldComponentProps } from "@dyrected/react";
import { SETTINGS_SLUG } from "../shared/load-settings.js";
import { DESCRIPTION_LIMIT, TITLE_LIMIT, resolveSeo, truncate } from "../shared/resolve.js";
import type { PreviewSettings, SeoSettings } from "../shared/types.js";


type Tab = "google" | "x" | "linkedin";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "google", label: "Google" },
  { id: "x", label: "X" },
  { id: "linkedin", label: "LinkedIn" },
];

const box = { border: "1px solid #e4e4e7", borderRadius: 8, padding: 16, background: "#fff", color: "#18181b", fontFamily: "system-ui, sans-serif" } as const;

function host(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** The numbers an editor needs: how long the text is against how long search shows. */
function Count({ length, limit }: { length: number; limit: number }) {
  const over = length > limit;
  return (
    <span style={{ fontSize: 12, color: over ? "#b91c1c" : "#71717a" }}>
      {length}/{limit}
      {over ? " · will be cut off in search results" : ""}
    </span>
  );
}

/**
 * The field that shows an editor how the page will look on Google, X and LinkedIn. It reads the form as they
 * type and stores nothing itself.
 */
export function SeoPreview(props: AdminFieldComponentProps) {
  const settings = (props.field.admin as { seo?: PreviewSettings } | undefined)?.seo;
  const [tab, setTab] = useState<Tab>("google");
  const client = useAdminClient() as { global(slug: string): { get(args?: { depth?: number }): Promise<unknown> } };
  const [saved, setSaved] = useState<SeoSettings | undefined>();

  // The site settings change how titles are written and which image is the fallback, so the preview reads them.
  useEffect(() => {
    let cancelled = false;
    client
      .global(SETTINGS_SLUG)
      .get({ depth: 1 })
      .then(
        (found) => {
          if (!cancelled) setSaved((found ?? undefined) as SeoSettings | undefined);
        },
        () => {
          // Without the settings the preview uses the options from code, which is what the site does too.
        },
      );
    return () => {
      cancelled = true;
    };
  }, [client]);
  const form = (props.data ?? props.context?.data ?? props.context?.formData ?? props.doc ?? {}) as Record<string, unknown>;
  const seo = settings ? resolveSeo(form, settings.collection, settings, saved) : undefined;
  if (!settings || !seo) return null;

  const title = seo.title || "Untitled page";
  const description = seo.description || "Add an SEO description, or fill the field this page's summary comes from.";
  return (
    <div style={{ display: "grid", gap: 12 }} data-testid="seo-preview">
      <div role="tablist" aria-label="Preview as" style={{ display: "flex", gap: 6 }}>
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            style={{ padding: "4px 12px", borderRadius: 999, border: "1px solid #d4d4d8", background: tab === item.id ? "#18181b" : "#fff", color: tab === item.id ? "#fff" : "#18181b", cursor: "pointer", fontSize: 13 }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "google" && (
        <div style={box}>
          <div style={{ fontSize: 12, color: "#4d5156" }}>{host(seo.url)}</div>
          <div style={{ fontSize: 20, color: "#1a0dab", margin: "2px 0" }}>{truncate(title, TITLE_LIMIT)}</div>
          <div style={{ fontSize: 14, color: "#4d5156" }}>{truncate(description, DESCRIPTION_LIMIT)}</div>
        </div>
      )}

      {tab !== "google" && (
        <div style={{ ...box, padding: 0, overflow: "hidden", maxWidth: 480 }}>
          {seo.image ? (
            <img src={seo.image} alt="" style={{ display: "block", width: "100%", aspectRatio: "1.91 / 1", objectFit: "cover" }} />
          ) : (
            <div style={{ aspectRatio: "1.91 / 1", background: "#f4f4f5", display: "grid", placeItems: "center", color: "#71717a", fontSize: 13 }}>No social image</div>
          )}
          <div style={{ padding: 12 }}>
            <div style={{ fontSize: 12, color: "#71717a", textTransform: tab === "linkedin" ? "none" : "lowercase" }}>{host(seo.url)}</div>
            <div style={{ fontWeight: 600, fontSize: 15 }}>{truncate(title, 70)}</div>
            {tab === "x" && <div style={{ fontSize: 13, color: "#52525b" }}>{truncate(description, 125)}</div>}
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12 }}>Title <Count length={seo.title.length} limit={TITLE_LIMIT} /></span>
        <span style={{ fontSize: 12 }}>Description <Count length={seo.description.length} limit={DESCRIPTION_LIMIT} /></span>
        {seo.noindex && <span style={{ fontSize: 12, color: "#b91c1c" }}>Hidden from search engines</span>}
      </div>
    </div>
  );
}
