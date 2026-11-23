"use client";

import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { Alert, Card, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import {
  HOLIDAY_HEADERS,
  MAX_HOLIDAY_ROWS,
  holidayRowFromSheet,
  type HolidayResult,
  type HolidayRow,
  type HolidayStatus,
} from "@/lib/holiday-sheet";

type Response = {
  applied: boolean;
  summary: { rows: number; add: number; rename: number; unchanged: number; errors: number };
  results: HolidayResult[];
};
type Holiday = { date: string; name: string };

const STATUS: Record<HolidayStatus, { label: string; style: string }> = {
  add: { label: "Will add", style: "bg-blue-50 text-blue-800 ring-blue-600/20" },
  rename: { label: "Will rename", style: "bg-amber-50 text-amber-800 ring-amber-600/20" },
  added: { label: "Added", style: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  renamed: { label: "Renamed", style: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  unchanged: { label: "Already there", style: "bg-slate-50 text-slate-600 ring-slate-500/20" },
  error: { label: "Error", style: "bg-red-50 text-red-700 ring-red-600/20" },
};

// Add a year's holidays at once: download the year as Excel (or an empty
// template), fill in dates and names, upload, check the preview, then apply.
export default function HolidayUpload({ year, holidays, onSaved }: { year: number; holidays: Holiday[]; onSaved: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<HolidayRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<Response | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function download() {
    const data = holidays.length
      ? holidays.map((h) => ({ [HOLIDAY_HEADERS[0]]: h.date, [HOLIDAY_HEADERS[1]]: h.name }))
      : [{ [HOLIDAY_HEADERS[0]]: `${year}-01-26`, [HOLIDAY_HEADERS[1]]: "Republic Day" }];
    const sheet = XLSX.utils.json_to_sheet(data, { header: [...HOLIDAY_HEADERS] });
    sheet["!cols"] = [{ wch: 14 }, { wch: 40 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Holidays");
    XLSX.writeFile(book, `holidays-${year}.xlsx`);
  }

  async function send(payload: HolidayRow[], apply: boolean) {
    setError("");
    try {
      setBusy(true);
      const res = await apiFetch<Response>("/api/holidays/bulk", {
        method: "POST",
        body: JSON.stringify({ rows: payload, apply }),
      });
      setResult(res);
      if (apply) onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process the file");
    } finally {
      setBusy(false);
    }
  }

  async function chooseFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setResult(null);
    setRows([]);
    setError("");
    if (!file) return;
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) return setError("Choose an Excel (.xlsx, .xls) or CSV file.");
    try {
      // raw: CSV cells stay as typed. Without it the library reads "01-03-2026"
      // month first (3 Jan) and quietly rolls "2026-02-30" into March.
      const book = XLSX.read(await file.arrayBuffer(), { type: "array", raw: true });
      const sheet = book.Sheets[book.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown> & { __rowNum__?: number }>(sheet, { defval: "", raw: true });
      // __rowNum__ is the row's place in the sheet (0 = headings), so blank rows keep the numbering right
      const parsed = raw
        .map((r, i) => holidayRowFromSheet(r, (r.__rowNum__ ?? i + 1) + 1))
        .filter((r): r is HolidayRow => r !== null);
      if (!parsed.length) return setError('The file has no holidays. Use the headings "Date" and "Holiday Name".');
      if (!parsed.some((r) => r.date)) return setError('No "Date" column found.');
      if (parsed.length > MAX_HOLIDAY_ROWS) return setError(`At most ${MAX_HOLIDAY_ROWS} holidays per file.`);
      setRows(parsed);
      setFileName(file.name);
      await send(parsed, false);
    } catch {
      setError("Could not read this file. Save it as .xlsx or .csv and try again.");
    }
  }

  function reset() {
    setRows([]);
    setResult(null);
    setFileName("");
    if (fileRef.current) fileRef.current.value = "";
  }

  const summary = result?.summary;
  const pending = summary ? summary.add + summary.rename : 0;

  return (
    <Card title="Upload Holidays from Excel">
      <div className="p-6 space-y-4">
        <p className="text-sm text-slate-600">
          Two columns: <span className="font-medium">Date</span> (an Excel date, 2026-01-26 or 26-01-2026) and{" "}
          <span className="font-medium">Holiday Name</span>. New dates are added and a different name renames
          that day&apos;s holiday. Nothing is deleted, and leaves already applied for keep their day count.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={download} disabled={busy} className={secondaryButtonClass}>
            Download {holidays.length ? `${year} Holidays` : "Template"}
          </button>
          <label className={`${primaryButtonClass} cursor-pointer`}>
            {busy && rows.length ? "Checking..." : "Upload File"}
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={chooseFile} className="sr-only" disabled={busy} />
          </label>
          {fileName && <span className="text-sm text-slate-600">{fileName} · {rows.length} row(s)</span>}
        </div>
        {error && <Alert tone="error">{error}</Alert>}

        {summary && result && (
          <>
            {result.applied ? (
              <Alert tone="success">
                {summary.add} holiday{summary.add === 1 ? "" : "s"} added, {summary.rename} renamed.
                {summary.errors > 0 && ` ${summary.errors} row(s) had errors and were not saved.`}
              </Alert>
            ) : (
              <Alert tone="info">
                Nothing has been saved yet: {summary.add} to add, {summary.rename} to rename, {summary.unchanged} already
                there{summary.errors > 0 && `, ${summary.errors} with errors (they will be skipped)`}.
              </Alert>
            )}
            <ul className="divide-y divide-slate-200 rounded-md border border-slate-200">
              {result.results.map((r) => (
                <li key={r.row} className="px-4 py-2 text-sm flex flex-wrap items-center gap-3">
                  <span className="w-14 text-xs text-slate-400">Row {r.row}</span>
                  <span className="w-28 font-medium text-slate-900">{r.date || "(no date)"}</span>
                  <span className="flex-1 text-slate-700">
                    {r.status === "rename" || r.status === "renamed" ? (
                      <>
                        <span className="line-through text-slate-400">{r.from}</span> → {r.name}
                      </>
                    ) : (
                      r.name
                    )}
                    {r.message && <span className="block text-red-700">{r.message}</span>}
                  </span>
                  <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS[r.status].style}`}>
                    {STATUS[r.status].label}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex gap-3">
              {!result.applied && pending > 0 && (
                <button type="button" disabled={busy} onClick={() => send(rows, true)} className={primaryButtonClass}>
                  {busy ? "Saving..." : `Apply ${pending} Change${pending === 1 ? "" : "s"}`}
                </button>
              )}
              <button type="button" disabled={busy} onClick={reset} className={secondaryButtonClass}>
                {result.applied ? "Upload Another File" : "Cancel"}
              </button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
