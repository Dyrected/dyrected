import { useEffect, useMemo, useState } from "react";
import { useAdminNotify } from "@dyrected/react";
import { SUBMISSION_STATUSES, type FormField, type SubmissionStatus } from "../../shared/types.js";
import { toCsv } from "../../shared/validate.js";
import {
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  ShieldAlertIcon,
  TrashIcon,
} from "../icons.js";
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  Input,
  Notice,
  SelectInput,
  card,
  heading,
  helpText,
  theme,
} from "../kit.js";
import { SUBMISSIONS, type Doc, type Setup } from "../lib/data.js";

const PAGE_SIZE = 25;
const MAX_EXPORT_ROWS = 1000;

const STATUS_TONE: Record<SubmissionStatus, "info" | "neutral" | "bad"> = {
  new: "info",
  read: "neutral",
  spam: "bad",
};

const STATUS_LABEL: Record<SubmissionStatus, string> = {
  new: "New",
  read: "Read",
  spam: "Spam",
};

function formatDate(value: unknown): string {
  if (!value) return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function summarizeData(data: Record<string, unknown> | undefined): string {
  if (!data) return "—";
  const pairs = Object.entries(data)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .slice(0, 2)
    .map(([, value]) => (Array.isArray(value) ? `${value.length} file(s)` : String(value)));
  return pairs.join(" · ") || "—";
}

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface SubmissionsTabProps {
  client: any;
  setup: Setup;
  forms: Doc[];
  initialFormId?: string;
}

export function SubmissionsTab({ client, setup, forms, initialFormId }: SubmissionsTabProps) {
  const notify = useAdminNotify();
  const [formFilter, setFormFilter] = useState<string>(initialFormId ?? "all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [rows, setRows] = useState<Doc[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | undefined>();
  const [reload, setReload] = useState<number>(0);

  useEffect(() => {
    if (initialFormId) {
      setFormFilter((prev) => (prev === initialFormId ? prev : initialFormId));
      setPage(1);
    }
  }, [initialFormId]);

  const formsById = useMemo(() => new Map(forms.map((form) => [form.id, form])), [forms]);
  const selectedForm = formFilter !== "all" ? formsById.get(formFilter) : undefined;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const where: Record<string, unknown> = {};
    if (formFilter !== "all") where.form = { equals: formFilter };
    if (statusFilter !== "all") where.status = { equals: statusFilter };

    client
      .find(SUBMISSIONS, {
        where: Object.keys(where).length > 0 ? where : undefined,
        limit: PAGE_SIZE,
        page,
        sort: "-createdAt",
        depth: 0,
      })
      .then(
        (result: { docs?: Doc[]; total?: number }) => {
          if (cancelled) return;
          setRows(result.docs ?? []);
          setTotal(result.total ?? (result.docs?.length ?? 0));
          setError("");
          setLoading(false);
        },
        (err: Error) => {
          if (cancelled) return;
          setError(err.message);
          setLoading(false);
        },
      );

    return () => {
      cancelled = true;
    };
  }, [client, formFilter, statusFilter, page, reload]);

  const visibleRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter((row) => {
      const hay = `${row.formName ?? ""} ${JSON.stringify(row.data ?? {})}`.toLowerCase();
      return hay.includes(query);
    });
  }, [rows, search]);

  const selected = useMemo(
    () => visibleRows.find((row) => row.id === selectedId) ?? rows.find((row) => row.id === selectedId),
    [visibleRows, rows, selectedId],
  );

  async function setStatus(id: string, status: SubmissionStatus) {
    setError("");
    try {
      await client.update(SUBMISSIONS, id, { status });
      setRows((prev) => prev.map((row) => (row.id === id ? { ...row, status } : row)));
      notify.success(`Marked as ${STATUS_LABEL[status].toLowerCase()}.`);
    } catch (err: any) {
      setError(err?.message ?? "Could not update submission status.");
    }
  }

  async function removeSubmission(id: string) {
    setError("");
    try {
      await client.delete(SUBMISSIONS, id);
      setConfirmDeleteId(undefined);
      if (selectedId === id) setSelectedId(undefined);
      setReload((count) => count + 1);
      notify.success("Submission deleted.");
    } catch (err: any) {
      setError(err?.message ?? "Could not delete submission.");
    }
  }

  async function exportCsv() {
    setExporting(true);
    setError("");
    try {
      const where: Record<string, unknown> = {};
      if (formFilter !== "all") where.form = { equals: formFilter };
      if (statusFilter !== "all") where.status = { equals: statusFilter };

      const all: Doc[] = [];
      let nextPage = 1;
      while (all.length < MAX_EXPORT_ROWS) {
        const result = await client.find(SUBMISSIONS, {
          where: Object.keys(where).length > 0 ? where : undefined,
          limit: 100,
          page: nextPage,
          sort: "-createdAt",
          depth: 0,
        });
        const docs: Doc[] = result.docs ?? [];
        all.push(...docs);
        if (docs.length < 100 || all.length >= (result.total ?? all.length)) break;
        nextPage += 1;
      }

      const trimmed = all.slice(0, MAX_EXPORT_ROWS);
      const query = search.trim().toLowerCase();
      const filtered = query
        ? trimmed.filter((row) => `${row.formName ?? ""} ${JSON.stringify(row.data ?? {})}`.toLowerCase().includes(query))
        : trimmed;

      const fieldKeys = selectedForm
        ? ((selectedForm.fields ?? []) as FormField[]).map((field) => field.name)
        : [...new Set(filtered.flatMap((row) => Object.keys((row.data ?? {}) as Record<string, unknown>)))];

      const columns = ["Form", "Status", "Submitted at", ...fieldKeys];
      const csvRows = filtered.map((row) => {
        const data = (row.data ?? {}) as Record<string, unknown>;
        return [
          row.formName ?? formsById.get(row.form)?.name ?? row.form ?? "",
          row.status ?? "new",
          row.createdAt ?? "",
          ...fieldKeys.map((key) => data[key] ?? ""),
        ];
      });

      const slug = selectedForm?.slug ?? "all-forms";
      downloadCsv(`${slug}-submissions.csv`, toCsv(columns, csvRows));
      notify.success(`Exported ${filtered.length} submission${filtered.length === 1 ? "" : "s"}.`);
    } catch (err: any) {
      setError(err?.message ?? "Could not export submissions.");
    } finally {
      setExporting(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {error && <Notice tone="bad">{error}</Notice>}

      <div className="fb-toolbar" style={{ padding: "10px 14px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end", flex: "1 1 420px" }}>
          <div style={{ minWidth: 170 }}>
            <label htmlFor="fb-sub-form" style={{ fontSize: 12, fontWeight: 500, color: theme.mutedText, display: "block", marginBottom: 3 }}>
              Form
            </label>
            <SelectInput
              id="fb-sub-form"
              value={formFilter}
              onValueChange={(value: string) => {
                setFormFilter(value);
                setPage(1);
                setSelectedId(undefined);
              }}
              options={[
                { value: "all", label: "All forms" },
                ...forms.map((form) => ({ value: form.id, label: form.name })),
              ]}
            />
          </div>

          <div style={{ minWidth: 135 }}>
            <label htmlFor="fb-sub-status" style={{ fontSize: 12, fontWeight: 500, color: theme.mutedText, display: "block", marginBottom: 3 }}>
              Status
            </label>
            <SelectInput
              id="fb-sub-status"
              value={statusFilter}
              onValueChange={(value: string) => {
                setStatusFilter(value);
                setPage(1);
              }}
              options={[
                { value: "all", label: "All statuses" },
                ...SUBMISSION_STATUSES.map((status) => ({ value: status, label: STATUS_LABEL[status] })),
              ]}
            />
          </div>

          <div style={{ minWidth: 190, flex: "1 1 190px" }}>
            <label htmlFor="fb-sub-search" style={{ fontSize: 12, fontWeight: 500, color: theme.mutedText, display: "block", marginBottom: 3 }}>
              Search
            </label>
            <Input
              id="fb-sub-search"
              placeholder="Filter loaded answers…"
              value={search}
              onChange={(event: any) => setSearch(event.target.value)}
            />
          </div>
        </div>

        <Button variant="primary" disabled={exporting || total === 0} onClick={() => void exportCsv()}>
          <DownloadIcon size={14} />
          <span>{exporting ? "Exporting…" : "Export CSV"}</span>
        </Button>
      </div>

      {loading ? (
        <p role="status" style={helpText}>
          Loading submissions…
        </p>
      ) : visibleRows.length === 0 ? (
        <section style={card}>
          <EmptyState title="No submissions yet">
            Submissions sent through your site appear here as soon as they pass spam checks.
          </EmptyState>
        </section>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: selected ? "minmax(0, 1.6fr) minmax(290px, 1fr)" : "minmax(0, 1fr)", gap: 14, alignItems: "start" }}>
          <div className="fb-scroll" style={{ ...card, padding: 0 }}>
            <table className="fb-table">
              <thead>
                <tr>
                  <th>Form</th>
                  <th>Summary</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => {
                  const status = (row.status ?? "new") as SubmissionStatus;
                  return (
                    <tr
                      key={row.id}
                      style={{ cursor: "pointer", background: selectedId === row.id ? theme.muted : undefined }}
                      onClick={() => setSelectedId(row.id)}
                    >
                      <td>
                        <strong>{row.formName ?? formsById.get(row.form)?.name ?? "Form"}</strong>
                      </td>
                      <td>{summarizeData(row.data)}</td>
                      <td>
                        <Badge tone={STATUS_TONE[status] ?? "neutral"}>{STATUS_LABEL[status] ?? status}</Badge>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>{formatDate(row.createdAt)}</td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }} onClick={(event) => event.stopPropagation()}>
                        <div style={{ display: "inline-flex", gap: 3, alignItems: "center" }}>
                          {confirmDeleteId === row.id ? (
                            <>
                              <Button variant="danger" onClick={() => void removeSubmission(row.id)}>
                                Confirm
                              </Button>
                              <Button onClick={() => setConfirmDeleteId(undefined)}>Cancel</Button>
                            </>
                          ) : (
                            <>
                              {status !== "read" && (
                                <IconButton tone="good" label="Mark read" onClick={() => void setStatus(row.id, "read")}>
                                  <CheckIcon size={14} />
                                </IconButton>
                              )}
                              {status !== "spam" && (
                                <IconButton label="Mark as spam" onClick={() => void setStatus(row.id, "spam")}>
                                  <ShieldAlertIcon size={14} />
                                </IconButton>
                              )}
                              <IconButton tone="danger" label="Delete" onClick={() => setConfirmDeleteId(row.id)}>
                                <TrashIcon size={14} />
                              </IconButton>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {totalPages > 1 && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderTop: `1px solid ${theme.border}` }}>
                <span style={helpText}>
                  Page {page} of {totalPages} ({total} total)
                </span>
                <div style={{ display: "flex", gap: 8 }}>
                  <Button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    Previous
                  </Button>
                  <Button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>

          {selected && (
            <aside className="fb-sticky" style={{ ...card, display: "flex", flexDirection: "column", gap: 14 }} aria-label="Submission details">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <h3 style={heading}>{selected.formName ?? "Submission"}</h3>
                <IconButton label="Close" onClick={() => setSelectedId(undefined)}>
                  <CloseIcon size={15} />
                </IconButton>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <Badge tone={STATUS_TONE[(selected.status ?? "new") as SubmissionStatus] ?? "neutral"}>
                  {STATUS_LABEL[(selected.status ?? "new") as SubmissionStatus] ?? selected.status}
                </Badge>
                <span style={helpText}>{formatDate(selected.createdAt)}</span>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {SUBMISSION_STATUSES.map((status) => (
                  <Button
                    key={status}
                    variant={selected.status === status ? "primary" : "quiet"}
                    onClick={() => void setStatus(selected.id, status)}
                  >
                    {STATUS_LABEL[status]}
                  </Button>
                ))}
              </div>
              <dl style={{ margin: 0, display: "flex", flexDirection: "column", gap: 10, borderTop: `1px solid ${theme.border}`, paddingTop: 12 }}>
                {Object.entries((selected.data ?? {}) as Record<string, unknown>).map(([key, value]) => {
                  const formDef = formsById.get(selected.form);
                  const fieldDef = ((formDef?.fields ?? []) as FormField[]).find((field) => field.name === key);
                  const label = fieldDef?.label ?? key;
                  const isFile = fieldDef?.type === "file" && Array.isArray(value);
                  return (
                    <div key={key}>
                      <dt style={{ fontSize: 12, fontWeight: 600, color: theme.mutedText }}>{label}</dt>
                      <dd style={{ margin: "2px 0 0", fontSize: 14, wordBreak: "break-word" }}>
                        {isFile ? (
                          <ul style={{ margin: 0, paddingLeft: 18 }}>
                            {(value as string[]).map((id) => (
                              <li key={id}>
                                <code>
                                  {setup.uploads}: {id}
                                </code>
                              </li>
                            ))}
                          </ul>
                        ) : Array.isArray(value) ? (
                          value.join(", ")
                        ) : typeof value === "boolean" ? (
                          value ? "Yes" : "No"
                        ) : (
                          String(value ?? "—")
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
