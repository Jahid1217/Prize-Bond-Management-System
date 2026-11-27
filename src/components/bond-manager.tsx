"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useActionState, useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { logout } from "@/app/auth/actions";
import { validateBond, type Bond, type SearchResult } from "@/lib/normalize";
import type { ImportRow, ImportSummary, PreviewRow } from "@/lib/import-rows";
import { readImport, exportSearch, type ExportKind } from "@/lib/spreadsheet";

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

function Dashboard({ navigate }: { navigate: (section: Section) => void }) {
  const { data, error, retry } = useLoad<DashboardData>("dashboard");
  if (!data) return <LoadState error={error} retry={retry} />;
  const metrics = [
    ["Total prize bond records", data.total], ["Total unique numbers", data.unique_numbers],
    ["Records with alphabet", data.with_alphabet], ["Records without alphabet", data.without_alphabet],
    ["Total imports", data.import_count],
  ] as const;
  return <>
    <div className="metrics">{metrics.map(([label, value], index) => <div className="metric" key={label}>
      <span className="metric-icon" aria-hidden="true">{["≡", "#", "A", "∅", "↥"][index]}</span>
      <p className="muted">{label}</p><strong>{value.toLocaleString()}</strong>
    </div>)}</div>
    <div className="panel mt-6">
      <div className="section-heading"><h2>Recent imports</h2><button className="secondary" onClick={() => navigate("Bulk Import")}>Bulk import</button></div>
      <DataTable headers={["File", "Date", "Rows", "Added", "Duplicates", "Invalid"]} empty="No imports yet."
        rows={data.recent.map(row => [row.file_name, dateLabel(row.created_at), row.total_rows, row.successful_rows, row.duplicate_rows, row.invalid_rows])} />
    </div>
  </>;
}

function AddNumber({ notify }: { notify: Notify }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
      form.reset();
      notify(`Saved prize bond ${result.record.number}.`);
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }
  return <section className="panel max-w-xl"><h2>Record details</h2>
    <form className="form-stack" onSubmit={add}>
      <label>Alphabet <span className="muted">(optional)</span><input className="field" name="alphabet" placeholder="AB" maxLength={32} disabled={busy} /></label>
      <label>Prize bond number<input className="field digits" name="number" inputMode="numeric" placeholder="0284749" required maxLength={64} disabled={busy} aria-describedby="digits-help" /></label>
      <p id="digits-help" className="muted">Enter seven Bangla or English digits, including any leading zero.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn self-start" disabled={busy}>{busy ? "Saving…" : "Save number"}</button>
    </form>
  </section>;
}

function BulkImport({ notify }: { notify: Notify }) {
  const [pending, setPending] = useState<{ id: string; file: string; rows: ImportRow[]; preview: PreviewRow[] }>();
  const [summary, setSummary] = useState<ImportSummary>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = pending?.preview.filter(row => row.status === "Ready").length ?? 0;
  const duplicates = pending?.preview.filter(row => row.status === "Duplicate").length ?? 0;
  const invalid = pending?.preview.filter(row => row.status === "Invalid").length ?? 0;
  async function previewFile(file: File) {
    setBusy(true); setError(""); setPending(undefined); setSummary(undefined);
    try {
      const rows = await readImport(file);
      const upload = { id: crypto.randomUUID(), file: file.name.slice(0, 255), rows };
      const result = await api<{ rows: PreviewRow[] }>("import", { ...upload, mode: "preview" });
      setPending({ ...upload, preview: result.rows });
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
  return <section className="panel">
    <h2>Upload a spreadsheet</h2>
    <p className="muted mt-2">Use a Number header and an optional Alphabet header in the first row. Format Excel numbers as text to keep leading zeros.</p>
    <label className="upload mt-4">Choose an Excel or CSV file<input type="file" className="field mt-2" accept=".xlsx,.xls,.csv" disabled={busy} onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) void previewFile(file);
    }} /><span className="muted">First worksheet · up to 2,000 rows · 4 MiB</span></label>
    {busy && <p className="mt-4 muted" role="status">{pending ? "Importing…" : "Preparing preview…"}</p>}
    {error && <p className="form-error mt-4" role="alert">{error}</p>}
    {pending && <div className="mt-6">
      <div className="section-heading"><h2>{summary ? "Import summary" : "Review import"}</h2>
        {!summary && <button className="btn" disabled={busy || ready + duplicates === 0} onClick={confirm}>Confirm import</button>}</div>
      <p className="break-all">{pending.file}</p>
      <p className="muted mt-2">
        {summary ? `${summary.total} total · ${summary.inserted} added · ${summary.duplicates} duplicates skipped · ${summary.invalid} invalid`
          : `${pending.rows.length} total · ${ready + duplicates} valid · ${ready} ready to add · ${duplicates} duplicates · ${invalid} invalid`}
      </p>
      {!summary && <p className="muted mt-2">Only valid, new records will be added. Duplicates are checked again when you confirm.</p>}
      <div className="mt-4"><DataTable headers={["Row", "Alphabet", "Number", summary ? "Preview status" : "Status", "Reason"]} empty="No rows."
        rows={pending.preview.map(row => [row.row, row.alphabet || "—", <span className="digits">{row.number || "—"}</span>, <span className={`pill ${row.status.toLowerCase()}`}>{row.status}</span>, row.reason || "—"])} /></div>
    </div>}
  </section>;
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
      <section className="panel mt-5"><h2>Search summary</h2><pre className="original">{report.original}</pre>
        <div className="button-row">{exportsList.map(([kind, label]) => <button className="secondary" key={kind} onClick={() => download(kind)} disabled={exporting}>{label}</button>)}</div>
      </section>
      <section className="panel mt-5"><h2>Matched ({report.matched.length})</h2><DataTable empty="No matching records." headers={["Alphabet", "Prize bond number", "Match status"]}
        rows={report.matched.map(row => [row.alphabet ?? "—", <span className="digits">{row.number}</span>, <span className="pill ready">Matched</span>])} /></section>
      <section className="panel mt-5"><h2>Not found ({report.missing.length})</h2><DataTable empty="No numbers in this category." headers={["Original input", "Prize bond number"]}
        rows={report.missing.map(row => [row.input, <span className="digits">{row.number}</span>])} /></section>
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
      rows={data.records.map(row => [row.alphabet ?? "—", <span className="digits">{row.number}</span>, dateLabel(row.created_at)])} /> : <LoadState error={error} retry={retry} />}
    <div className="button-row mt-4"><button className="secondary" disabled={pages.length === 1} onClick={() => setPages(previous => previous.slice(0, -1))}>Previous</button>
      <span className="muted">Page {pages.length}</span><button className="secondary" disabled={!data?.next} onClick={() => { if (data?.next) setPages([...pages, data.next]); }}>Next</button></div>
  </section>;
}

const descriptions: Record<Section, string> = {
  Dashboard: "An overview of your shared prize bond database.",
  "Add Number": "Save a single prize bond record.",
  "Bulk Import": "Preview spreadsheet rows before adding them to the database.",
  "Search Numbers": "Look up exact matches across all alphabets.",
  Records: "Browse the shared database, newest records first.",
};

export default function BondManager({ name }: { name: string }) {
  const [section, setSection] = useState<Section>("Dashboard");
  const [notice, setNotice] = useState<{ message: string; error: boolean }>();
  const [logoutState, logoutAction, signingOut] = useActionState(logout, {});
  const notify = useCallback<Notify>((message, error = false) => setNotice({ message, error }), []);

  useEffect(() => {
    const auth = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
    const { data: { subscription } } = auth.auth.onAuthStateChange(event => {
      if (event === "SIGNED_OUT") window.location.assign("/login");
    });
    return () => subscription.unsubscribe();
  }, []);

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
      <header className="page-heading"><h1>{section}</h1><p className="muted">{descriptions[section]}</p></header>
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
