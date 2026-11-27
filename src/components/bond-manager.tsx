"use client";

import { useActionState, useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { logout } from "@/app/auth/actions";
import { toEnglishDigits, validateBond, type Bond, type SearchResult } from "@/lib/normalize";
import type { ImportRow, ImportSummary, PreviewRow } from "@/lib/import-rows";
import { readImport, exportSearch, downloadExcelTemplate, type ExportKind } from "@/lib/spreadsheet";

const sections = ["Dashboard", "Add Number", "Bulk Import", "Search Numbers", "Records"] as const;
const glyphs = ["▦", "+", "↥", "⌕", "≡"];
type Section = typeof sections[number];
type Notify = (message: string, error?: boolean) => void;
type Cursor = { date: string; id: string };
type RecordPage = { records: Bond[]; next: Cursor | null };
type DashboardData = {
  total: number; unique_numbers: number; with_alphabet: number; without_alphabet: number; import_count: number;
  recent: { id: string; file_name: string; total_rows: number; successful_rows: number; duplicate_rows: number; invalid_rows: number; created_at: string }[];
};

async function api<T>(path: string, payload?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    signal,
    ...(payload ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) } : {}),
  });
  if (response.status === 401) {
    window.location.assign("/login");
    throw new Error("Sign in to continue.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new Error(data?.error ?? "The request failed. Try again.");
  return data;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "The request failed. Try again.";
}

function dateLabel(value: string) {
  return new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" });
}

function DataTable({ headers, rows, empty }: { headers: string[]; rows: ReactNode[][]; empty: string }) {
  const [page, setPage] = useState(0);
  const pageSize = 50;
  if (!rows.length) return <p className="empty">{empty}</p>;
  return <>
    <div className="table-wrap" tabIndex={0} role="region" aria-label={headers.join(", ")}><table>
      <thead><tr>{headers.map(header => <th scope="col" key={header}>{header}</th>)}</tr></thead>
      <tbody>{rows.slice(page * pageSize, (page + 1) * pageSize).map((row, index) =>
        <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody>
    </table></div>
    {rows.length > pageSize && <div className="button-row mt-4">
      <button className="secondary" disabled={!page} onClick={() => setPage(page - 1)}>Previous rows</button>
      <span className="muted">{page * pageSize + 1}–{Math.min((page + 1) * pageSize, rows.length)} of {rows.length}</span>
      <button className="secondary" disabled={(page + 1) * pageSize >= rows.length} onClick={() => setPage(page + 1)}>Next rows</button>
    </div>}
  </>;
}

function useLoad<T>(path: string) {
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>();
  const [attempt, setAttempt] = useState(0);
  const key = `${path}:${attempt}`;
  useEffect(() => {
    const controller = new AbortController();
    api<T>(path, undefined, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ key, data });
    }).catch(error => {
      if (!controller.signal.aborted) setState({ key, error: errorMessage(error) });
    });
    return () => controller.abort();
  }, [key, path]);
  return { data: state?.key === key ? state.data : undefined, error: state?.key === key ? state.error : undefined, retry: () => setAttempt(count => count + 1) };
}

function LoadState({ error, retry }: { error?: string; retry: () => void }) {
  return error ? <div className="panel"><p className="form-error" role="alert">{error}</p><button className="secondary mt-3" onClick={retry}>Try again</button></div>
    : <p className="panel muted" role="status">Loading…</p>;
}

const quickActions: { section: Section; icon: string; text: string; cta: string; tone: string }[] = [
  { section: "Add Number", icon: "+", text: "Save one prize bond with an optional two-letter alphabet.", cta: "Add a number", tone: "green" },
  { section: "Bulk Import", icon: "↥", text: "Upload an Excel or CSV file, review every row, then confirm.", cta: "Import a file", tone: "blue" },
  { section: "Search Numbers", icon: "⌕", text: "Check up to 50 numbers at once and export the results.", cta: "Search numbers", tone: "amber" },
];

function TemplateLinks({ compact = false }: { compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setBusy(true);
    setError("");
    try { await downloadExcelTemplate(); }
    catch { setError("Could not download the Excel template. Try again."); }
    finally { setBusy(false); }
  }
  return <div className="button-row">
    <a className={compact ? "template-link" : "secondary template-btn"} href="/prize-bond-template.csv" download>⤓ CSV template</a>
    <button type="button" className={compact ? "template-link" : "secondary template-btn"} disabled={busy} onClick={download}>{busy ? "Preparing template…" : "⤓ Excel template"}</button>
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}

function Dashboard({ navigate }: { navigate: (section: Section) => void }) {
  const { data, error, retry } = useLoad<DashboardData>("dashboard");
  const metrics = data ? [
    ["Total prize bond records", data.total], ["Total unique numbers", data.unique_numbers],
    ["Records with alphabet", data.with_alphabet], ["Records without alphabet", data.without_alphabet],
    ["Total imports", data.import_count],
  ] as const : [];
  return <>
    <section aria-labelledby="quick-actions">
      <h2 id="quick-actions" className="sr-only">Quick actions</h2>
      <div className="actions">{quickActions.map(action => <button type="button" key={action.section}
        className={`action-card tone-${action.tone}`} onClick={() => navigate(action.section)}>
        <span className="action-icon" aria-hidden="true">{action.icon}</span>
        <span className="action-title">{action.section}</span>
        <span className="action-text">{action.text}</span>
        <span className="action-cta">{action.cta} <span aria-hidden="true">→</span></span>
      </button>)}</div>
      <div className="template-bar"><span><strong>Have many numbers?</strong> <span className="muted">Download a template, fill it in, and upload it in Bulk Import.</span></span><TemplateLinks compact /></div>
    </section>
    {!data ? <div className="mt-6"><LoadState error={error} retry={retry} /></div> : <>
      {data.total === 0 && <div className="welcome mt-6">
        <h2>Your database is empty</h2>
        <p className="muted mt-1">Add your first prize bond number, or import many at once with the CSV template.</p>
        <div className="button-row mt-4"><button className="btn" onClick={() => navigate("Add Number")}>+ Add first number</button>
          <button className="secondary" onClick={() => navigate("Bulk Import")}>↥ Bulk import</button></div>
      </div>}
      <h2 className="mt-8 mb-3">Overview</h2>
      <div className="metrics">{metrics.map(([label, value], index) => <div className="metric" key={label}>
        <span className="metric-icon" aria-hidden="true">{["≡", "#", "A", "∅", "↥"][index]}</span>
        <p className="muted">{label}</p><strong>{value.toLocaleString()}</strong>
      </div>)}</div>
      <div className="panel mt-6">
        <div className="section-heading"><h2>Recent imports</h2><button className="secondary" onClick={() => navigate("Bulk Import")}>↥ Bulk import</button></div>
        <DataTable headers={["File", "Date", "Rows", "Added", "Duplicates", "Invalid"]} empty="No imports yet. Your recent uploads will show up here."
          rows={data.recent.map(row => [row.file_name, dateLabel(row.created_at), row.total_rows, row.successful_rows, row.duplicate_rows, row.invalid_rows])} />
      </div>
    </>}
  </>;
}

function AddNumber({ notify }: { notify: Notify }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [number, setNumber] = useState("");
  const [saved, setSaved] = useState<{ alphabet: string | null; number: string }[]>([]);
  const digits = toEnglishDigits(number.trim());
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const result = validateBond(String(fields.get("alphabet")), String(fields.get("number")));
    setError("");
    if (!result.record) { setError(result.error); return; }
    setBusy(true);
    try {
      await api("bonds", result.record);
      const record = result.record;
      form.reset(); setNumber("");
      setSaved(previous => [record, ...previous].slice(0, 10));
      notify(`Saved prize bond ${record.alphabet ? `${record.alphabet} ` : ""}${record.number}.`);
      window.setTimeout(() => form.querySelector<HTMLInputElement>("[name=number]")?.focus());
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }
  return <div className="two-col">
    <section className="panel"><h2>Record details</h2>
      <form className="form-stack" onSubmit={add}>
        <label>Alphabet <span className="muted">(optional)</span><input className="field uppercase" name="alphabet" placeholder="AB" maxLength={32} autoComplete="off" disabled={busy} /></label>
        <label>Prize bond number<input className="field digits big-field" name="number" inputMode="numeric" placeholder="0284749" required maxLength={64}
          autoComplete="off" autoFocus disabled={busy} aria-describedby="digits-help" value={number} onChange={event => setNumber(event.target.value)} /></label>
        <p id="digits-help" className="muted">
          {digits ? <><span className={/^[0-9]{7}$/.test(digits) ? "ok-text" : ""}>{digits.replace(/\D/g, "").length}/7 digits</span>
            {digits !== number.trim() && <> · will be saved as <span className="digits">{digits}</span></>}</>
            : "Enter seven Bangla or English digits, including any leading zero."}
        </p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn self-start" disabled={busy}>{busy ? "Saving…" : "Save number"}</button>
      </form>
    </section>
    <aside className="panel">
      <h2>Saved just now</h2>
      {saved.length ? <ul className="saved-list">{saved.map(row => <li key={`${row.alphabet}:${row.number}`}>
        <span className="pill ready">✓</span><span className="digits">{row.alphabet ? `${row.alphabet} ` : ""}{row.number}</span></li>)}</ul>
        : <p className="empty">Numbers you save will appear here. Press Enter to save quickly.</p>}
    </aside>
  </div>;
}

function BulkImport({ notify }: { notify: Notify }) {
  const [pending, setPending] = useState<{ id: string; file: string; rows: ImportRow[]; preview: PreviewRow[] }>();
  const [summary, setSummary] = useState<ImportSummary>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const ready = pending?.preview.filter(row => row.status === "Ready").length ?? 0;
  const duplicates = pending?.preview.filter(row => row.status === "Duplicate").length ?? 0;
  const invalid = pending?.preview.filter(row => row.status === "Invalid").length ?? 0;
  async function previewFile(file: File) {
    setBusy(true); setError(""); setPending(undefined); setSummary(undefined);
    try {
      const rows = await readImport(file);
      const upload = { file: file.name.slice(0, 255), rows };
      const result = await api<{ id: string; rows: PreviewRow[] }>("import", { ...upload, mode: "preview" });
      setPending({ ...upload, id: result.id, preview: result.rows });
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }
  async function confirm() {
    if (!pending) return;
    setBusy(true); setError("");
    try {
      const { id, file, rows } = pending;
      const result = await api<ImportSummary>("import", { id, file, rows, mode: "confirm" });
      setSummary(result);
      notify("Import complete.");
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }
  function reset() { setPending(undefined); setSummary(undefined); setError(""); }
  return <>
    {!pending && <section className="panel">
      <ol className="steps">
        <li><span className="step-no">1</span><div><h2>Download a template</h2>
          <p className="muted mt-1">Start from a ready-made file with the correct headers.</p><div className="mt-3"><TemplateLinks /></div></div></li>
        <li><span className="step-no">2</span><div><h2>Fill in your numbers</h2>
          <p className="muted mt-1">Keep the header row. <b>Alphabet</b> is optional (two English letters). <b>Number</b> must be 7 digits, including leading zeros.</p>
          <table className="example mt-3"><thead><tr><th>Alphabet</th><th>Number</th></tr></thead>
            <tbody><tr><td>AB</td><td className="digits">0284749</td></tr><tr><td>CD</td><td className="digits">2004791</td></tr><tr><td className="muted">(blank)</td><td className="digits">1234567</td></tr></tbody></table>
          <p className="muted mt-2 text-sm">Tip: In Excel, format the Number column as <b>Text</b> so leading zeros are kept.</p></div></li>
        <li><span className="step-no">3</span><div className="grow"><h2>Upload and review</h2>
          <label className={`dropzone mt-3 ${dragging ? "dragging" : ""}`}
            onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
            onDrop={event => { event.preventDefault(); setDragging(false); const file = event.dataTransfer.files[0]; if (file && !busy) void previewFile(file); }}>
            <span className="drop-icon" aria-hidden="true">↥</span>
            <span className="drop-title">{busy ? "Preparing preview…" : "Drop your file here, or click to choose"}</span>
            <span className="muted">.xlsx, .xls or .csv · first worksheet · up to 2,000 rows · 4 MiB</span>
            <input type="file" className="sr-only" accept=".xlsx,.xls,.csv" disabled={busy} onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void previewFile(file);
            }} />
          </label>
          {error && <p className="form-error mt-4" role="alert">{error}</p>}
        </div></li>
      </ol>
    </section>}
    {pending && <section className="panel">
      <div className="section-heading"><div><h2>{summary ? "Import complete" : "Review import"}</h2><p className="muted break-all">{pending.file} · {pending.rows.length} rows</p></div>
        <div className="button-row">
          <button className="secondary" disabled={busy} onClick={reset}>{summary ? "Import another file" : "Choose a different file"}</button>
          {!summary && <button className="btn" disabled={busy || ready + duplicates === 0} onClick={confirm}>{busy ? "Importing…" : "Confirm import"}</button>}
        </div></div>
      <div className="stat-chips mt-4">{(summary
        ? [["ready", "Added", summary.inserted], ["duplicate", "Duplicates skipped", summary.duplicates], ["invalid", "Invalid", summary.invalid]]
        : [["valid", "Valid", ready + duplicates], ["ready", "Ready to add", ready], ["duplicate", "Duplicates", duplicates], ["invalid", "Invalid", invalid]]
      ).map(([tone, label, value]) => <div key={tone} className={`stat-chip ${tone}`}><strong>{Number(value).toLocaleString()}</strong><span>{label}</span></div>)}</div>
      {!summary && <p className="muted mt-3">Only valid, new records will be added. Duplicates are checked again when you confirm.</p>}
      {busy && <p className="mt-3 muted" role="status">Importing…</p>}
      {error && <p className="form-error mt-4" role="alert">{error}</p>}
      <div className="mt-4"><DataTable headers={["Row", "Alphabet", "Number", summary ? "Preview status" : "Status", "Reason"]} empty="No rows."
        rows={pending.preview.map(row => [row.row, row.alphabet || "—", <span key="number" className="digits">{row.number || "—"}</span>, <span key="status" className={`pill ${row.status.toLowerCase()}`}>{row.status}</span>, row.reason || "—"])} /></div>
    </section>}
  </>;
}

const exportsList: [ExportKind, string][] = [
  ["matched", "Export matched records"], ["missing", "Export not found numbers"],
  ["invalid", "Export invalid numbers"], ["complete", "Export complete report"],
];

function SearchNumbers({ notify }: { notify: Notify }) {
  const [report, setReport] = useState<SearchResult>();
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = String(new FormData(event.currentTarget).get("input"));
    setBusy(true); setReport(undefined);
    try { setReport(await api<SearchResult>("search", { input })); }
    catch (error) { notify(errorMessage(error), true); }
    finally { setBusy(false); }
  }
  async function download(kind: ExportKind) {
    if (!report) return;
    setExporting(true);
    try { await exportSearch(report, kind); }
    catch (error) { notify(errorMessage(error), true); }
    finally { setExporting(false); }
  }
  return <>
    <section className="panel"><form onSubmit={search} className="form-stack no-top">
      <label>Prize bond numbers<textarea className="field digits" name="input" rows={5} required maxLength={5000} placeholder={"AB 2004791\n0284749, ৬৩৮৩৮৬২"} aria-describedby="search-help" /></label>
      <p id="search-help" className="muted">Separate up to 50 entries with commas, spaces, or new lines. Matching uses the seven digits only.</p>
      <button className="btn self-start" disabled={busy}>{busy ? "Searching…" : "Search numbers"}</button>
    </form></section>
    {report && <>
      <section className="panel mt-5"><h2>Search summary</h2>
        <div className="stat-chips mt-3">{([["ready", "Matched", report.matched.length], ["duplicate", "Not found", report.missing.length], ["invalid", "Invalid", report.invalid.length]] as const)
          .map(([tone, label, value]) => <div key={tone} className={`stat-chip ${tone}`}><strong>{value}</strong><span>{label}</span></div>)}</div>
        <pre className="original">{report.original}</pre>
        <div className="button-row">{exportsList.map(([kind, label]) => <button className="secondary" key={kind} onClick={() => download(kind)} disabled={exporting}>{label}</button>)}</div>
      </section>
      <section className="panel mt-5"><h2>Matched ({report.matched.length})</h2><DataTable empty="No matching records." headers={["Alphabet", "Prize bond number", "Match status"]}
        rows={report.matched.map(row => [row.alphabet ?? "—", <span key="number" className="digits">{row.number}</span>, <span key="status" className="pill ready">Matched</span>])} /></section>
      <section className="panel mt-5"><h2>Not found ({report.missing.length})</h2><DataTable empty="No numbers in this category." headers={["Original input", "Prize bond number"]}
        rows={report.missing.map(row => [row.input, <span key="number" className="digits">{row.number}</span>])} /></section>
      <section className="panel mt-5"><h2>Invalid ({report.invalid.length})</h2><DataTable empty="No invalid inputs." headers={["Original input", "Reason"]}
        rows={report.invalid.map(row => [row.input, row.reason])} /></section>
    </>}
  </>;
}

function Records() {
  const [pages, setPages] = useState<(Cursor | null)[]>([null]);
  const cursor = pages.at(-1);
  const { data, error, retry } = useLoad<RecordPage>(cursor ? `bonds?${new URLSearchParams(cursor)}` : "bonds");
  return <section className="panel"><div className="section-heading"><h2>All prize bonds</h2><button className="secondary" onClick={() => { setPages([null]); retry(); }}>Refresh</button></div>
    {data ? <DataTable empty="No prize bonds have been added." headers={["Alphabet", "Prize bond number", "Added"]}
      rows={data.records.map(row => [row.alphabet ?? "—", <span key="number" className="digits">{row.number}</span>, dateLabel(row.created_at)])} /> : <LoadState error={error} retry={retry} />}
    <div className="button-row mt-4"><button className="secondary" disabled={pages.length === 1} onClick={() => setPages(previous => previous.slice(0, -1))}>Previous</button>
      <span className="muted">Page {pages.length}</span><button className="secondary" disabled={!data?.next} onClick={() => { if (data?.next) setPages([...pages, data.next]); }}>Next</button></div>
  </section>;
}

const descriptions: Record<Section, string> = {
  Dashboard: "What would you like to do today? Pick a quick action or check the overview below.",
  "Add Number": "Save a single prize bond record.",
  "Bulk Import": "Add many numbers at once from an Excel or CSV file. Nothing is saved until you confirm.",
  "Search Numbers": "Look up exact matches across all alphabets.",
  Records: "Browse the shared database, newest records first.",
};

export default function BondManager({ name }: { name: string }) {
  const [section, setSection] = useState<Section>("Dashboard");
  const [notice, setNotice] = useState<{ message: string; error: boolean }>();
  const [logoutState, logoutAction, signingOut] = useActionState(logout, {});
  const notify = useCallback<Notify>((message, error = false) => setNotice({ message, error }), []);

  useEffect(() => {
    if (!notice || notice.error) return;
    const timeout = window.setTimeout(() => setNotice(undefined), 5500);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark" aria-hidden="true">P</span><span>Prize Bond Manager</span></div>
      <nav aria-label="Main navigation">{sections.map((item, index) => <button type="button" key={item} aria-current={section === item ? "page" : undefined}
        onClick={() => { setSection(item); setNotice(undefined); }}><span aria-hidden="true">{glyphs[index]}</span>{item}</button>)}</nav>
      <div className="account">
        <span className="avatar" aria-hidden="true">{name[0].toUpperCase()}</span><span className="account-name">{name}</span>
        <form action={logoutAction}><button disabled={signingOut}>{signingOut ? "Signing out…" : "Logout"}</button></form>
        {logoutState.error && <p role="alert">{logoutState.error}</p>}
      </div>
    </aside>
    <main className="workspace">
      <header className="page-heading"><h1>{section === "Dashboard" ? `Welcome, ${name}` : section}</h1><p className="muted">{descriptions[section]}</p></header>
      {section === "Dashboard" && <Dashboard navigate={setSection} />}
      {section === "Add Number" && <AddNumber notify={notify} />}
      {section === "Bulk Import" && <BulkImport notify={notify} />}
      {section === "Search Numbers" && <SearchNumbers notify={notify} />}
      {section === "Records" && <Records />}
    </main>
    {notice && <div className={`toast ${notice.error ? "toast-error" : ""}`}><p role={notice.error ? "alert" : "status"}>{notice.message}</p>
      <button aria-label="Dismiss notification" onClick={() => setNotice(undefined)}>×</button></div>}
  </div>;
}
