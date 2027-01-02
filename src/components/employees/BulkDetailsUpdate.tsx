
"use client";

import { useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  Alert,
  Card,
  StatCard,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import {
  DETAIL_COLUMNS,
  type DetailRow,
} from "@/lib/employee-sheet";
import { parseEmployeeFile } from "@/lib/employee-file-parser";

type Change = {
  field: string;
  label: string;
  from: string;
  to: string;
};

type RowResult = {
  row: number;
  employeeId: string;
  name: string;
  status: "update" | "unchanged" | "error" | "updated";
  changes: Change[];
  message: string;
};

type Response = {
  applied: boolean;
  summary: {
    rows: number;
    update: number;
    updated: number;
    unchanged: number;
    errors: number;
  };
  results: RowResult[];
};

const STATUS_STYLE: Record<RowResult["status"], string> = {
  update: "bg-blue-50 text-blue-800 ring-blue-600/20",
  updated: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  unchanged: "bg-slate-50 text-slate-600 ring-slate-500/20",
  error: "bg-red-50 text-red-700 ring-red-600/20",
};

const STATUS_LABEL: Record<RowResult["status"], string> = {
  update: "Will update",
  updated: "Updated",
  unchanged: "No change",
  error: "Error",
};

// Fill in or correct many employees' details at once: download the current
// details as Excel, edit, upload, check the preview, then apply.
export default function BulkDetailsUpdate() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<DetailRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<Response | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);

  async function download() {
    setError("");

    try {
      setBusy(true);

      const data = await apiFetch<{ rows: DetailRow[] }>(
        "/api/employees/bulk-update"
      );

      const headers = DETAIL_COLUMNS.map((c) => c.header);

      const sheetRows = data.rows.map((r) =>
        Object.fromEntries(
          DETAIL_COLUMNS.map((c) => [c.header, r[c.key] ?? ""])
        )
      );

      const sheet = XLSX.utils.json_to_sheet(sheetRows, {
        header: headers,
      });

      sheet["!cols"] = headers.map((h) => ({
        wch: Math.max(14, h.length + 2),
      }));

      // Long numbers (account numbers, phones) must stay text:
      // Excel rounds numbers after 15 digits. "@" is Excel's Text format.
      const textColumns: (typeof headers)[number][] = [
        "Bank Account Number",
        "Phone",
        "Emergency Contact Phone",
        "Emergency Contact Alternate Phone",
      ];

      for (const header of textColumns) {
        const c = headers.indexOf(header);

        for (let r = 1; r <= Math.max(sheetRows.length, 200); r++) {
          const ref = XLSX.utils.encode_cell({ r, c });
          const cell = sheet[ref] ?? { t: "s", v: "" };

          cell.t = "s";
          cell.v = String(cell.v ?? "");
          cell.z = "@";
          sheet[ref] = cell;
        }
      }

      sheet["!ref"] = XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: {
          r: Math.max(sheetRows.length, 200),
          c: headers.length - 1,
        },
      });

      const book = XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(book, sheet, "Employees");

      XLSX.writeFile(
        book,
        `employee-details-${new Date().toISOString().slice(0, 10)}.xlsx`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not download the details"
      );
    } finally {
      setBusy(false);
    }
  }

  async function send(payload: DetailRow[], apply: boolean) {
    setError("");

    try {
      setBusy(true);

      setResult(
        await apiFetch<Response>("/api/employees/bulk-update", {
          method: "POST",
          body: JSON.stringify({ rows: payload, apply }),
        })
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not process the file"
      );
    } finally {
      setBusy(false);
    }
  }

  async function chooseFile(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    setResult(null);
    setRows([]);
    setFileName("");
    setError("");

    if (!file) return;

    try {
      setBusy(true);

      // Use the shared parser for all supported employee file formats.
      const parsed = await parseEmployeeFile(file);

      setRows(parsed.rows);
      setFileName(file.name);

      // Always request a preview first. No employee records are saved here.
      await send(parsed.rows, false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not read this file. Check the file format and contents."
      );
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setRows([]);
    setResult(null);
    setFileName("");
    setError("");

    if (fileRef.current) {
      fileRef.current.value = "";
    }
  }

  const summary = result?.summary;

  const listed = (result?.results ?? []).filter(
    (r) => showAll || r.status !== "unchanged"
  );

  return (
    <div className="space-y-6">
      <Card title="Update Employee Details">
        <div className="p-5 space-y-5">
          <ol className="list-decimal pl-5 space-y-1 text-sm text-slate-700">
            <li>
              <span className="font-medium">Download</span> the current
              details of every employee as an Excel file.
            </li>
            <li>
              Fill in or correct cells. Keep the{" "}
              <span className="font-medium">Employee ID</span> column;
              rows are matched by it.
            </li>
            <li>
              <span className="font-medium">Upload</span> the file,
              check the preview, then apply.
            </li>
          </ol>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
            <p>
              Empty cells change nothing (to clear a value, use the
              employee&apos;s Edit page).
            </p>
            <p>
              Dates: an Excel date, or 2026-01-15 / 15-01-2026.
              Gender: Male, Female or Other. Employment type: Full
              Time, Part Time, Intern or Contract.
            </p>
            <p>
              Department and Designation must match existing names;
              Team Manager ID is the team manager&apos;s Employee ID.
              Employment status is not changed here.
            </p>
            <p>
              Changing the Official Email also changes the
              person&apos;s login email (same password).
            </p>
            <p>
              Bank columns: the first time, fill in holder name, bank
              name, account number and IFSC (account type defaults to
              Savings). Keep account numbers as text: the downloaded
              file is set up for this, but numbers pasted from
              elsewhere may be rounded by Excel.
            </p>
            <p>
              Supported formats: XLSX, XLS, CSV, TXT, DOCX and
              text-based PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={download}
              disabled={busy}
              className={secondaryButtonClass}
            >
              Download Current Details
            </button>

            <label className={`${primaryButtonClass} cursor-pointer`}>
              {busy && rows.length ? "Checking..." : "Upload Filled File"}

              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv,.txt,.docx,.pdf"
                onChange={chooseFile}
                className="sr-only"
                disabled={busy}
              />
            </label>

            {fileName && (
              <span className="text-sm text-slate-600">
                {fileName} · {rows.length} row(s)
              </span>
            )}
          </div>

          {error && <Alert tone="error">{error}</Alert>}
        </div>
      </Card>

      {summary && result && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Rows" value={summary.rows} />

            <StatCard
              label={result.applied ? "Updated" : "Will Update"}
              value={
                result.applied ? summary.updated : summary.update
              }
              tone="green"
            />

            <StatCard
              label="No Change"
              value={summary.unchanged}
            />

            <StatCard
              label="Errors"
              value={summary.errors}
              tone={summary.errors ? "red" : "default"}
            />
          </div>

          {result.applied ? (
            <Alert tone="success">
              {summary.updated} employee
              {summary.updated === 1 ? "" : "s"} updated.
              {summary.errors > 0 &&
                ` ${summary.errors} row(s) had errors and were not saved; fix them and upload again.`}
            </Alert>
          ) : (
            <Alert tone="info">
              Nothing has been saved yet. {summary.update} employee
              {summary.update === 1 ? "" : "s"} will be updated
              {summary.errors > 0 &&
                `; ${summary.errors} row(s) with errors will be skipped`}
              .
            </Alert>
          )}

          <Card
            title={result.applied ? "Results" : "Preview"}
            actions={
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={showAll}
                  onChange={(e) => setShowAll(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Show unchanged rows
              </label>
            }
          >
            {listed.length === 0 ? (
              <p className="p-5 text-sm text-slate-500">
                Every row is already up to date.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {listed.map((r) => (
                  <li
                    key={`${r.row}-${r.employeeId}`}
                    className="px-5 py-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-400">
                        Row {r.row}
                      </span>

                      <span className="font-medium text-slate-900">
                        {r.employeeId || "(no ID)"}
                      </span>

                      {r.name && (
                        <span className="text-slate-600">
                          {r.name}
                        </span>
                      )}

                      <span
                        className={`ml-auto inline-flex rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_STYLE[r.status]}`}
                      >
                        {STATUS_LABEL[r.status]}
                      </span>
                    </div>

                    {r.changes.length > 0 && r.status !== "error" && (
                      <ul className="mt-1.5 space-y-0.5 text-slate-700">
                        {r.changes.map((c) => (
                          <li key={c.field}>
                            <span className="text-slate-500">
                              {c.label}:
                            </span>{" "}
                            <span className="line-through text-slate-400">
                              {c.from || "empty"}
                            </span>{" "}
                            →{" "}
                            <span className="font-medium">
                              {c.to}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {r.message && (
                      <p
                        className={`mt-1 ${
                          r.status === "error"
                            ? "text-red-700"
                            : "text-slate-500"
                        }`}
                      >
                        {r.message}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="flex gap-3">
            {!result.applied && summary.update > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => send(rows, true)}
                className={primaryButtonClass}
              >
                {busy
                  ? "Saving..."
                  : `Apply ${summary.update} Update${
                      summary.update === 1 ? "" : "s"
                    }`}
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={reset}
              className={secondaryButtonClass}
            >
              {result.applied ? "Upload Another File" : "Cancel"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
