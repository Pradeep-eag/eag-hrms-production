"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert, Card, StatCard, StatusBadge, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { istDate } from "@/lib/attendance";
import { apiFetch } from "@/lib/client-api";
import { formatMonth, formatMoney } from "@/lib/payroll";
import { useApiData } from "@/lib/use-api-data";
import { pdfUrl, type PayslipRow } from "@/components/payroll/types";

type Totals = { _id: "Draft" | "Published"; count: number; gross: number; net: number }[];
type RunResult = { message: string; missingSalary?: string[] };

// HR: run payroll for a month, check the drafts, publish them, export the report
export default function PayrollAdmin() {
  const thisMonth = istDate().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [q, setQ] = useState("");
  const url = `/api/payroll?month=${month}&limit=100${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ""}`;
  const { data, error: loadError, loading, reload } = useApiData<{ payslips: PayslipRow[]; total: number; totals: Totals }>(month ? url : null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [missing, setMissing] = useState<string[]>([]);

  const totals = data?.totals ?? [];
  const drafts = totals.find((t) => t._id === "Draft")?.count ?? 0;
  const published = totals.find((t) => t._id === "Published")?.count ?? 0;
  const netTotal = totals.reduce((sum, t) => sum + t.net, 0);
  const grossTotal = totals.reduce((sum, t) => sum + t.gross, 0);

  async function act(action: () => Promise<RunResult>) {
    setError("");
    setNotice("");
    setMissing([]);
    try {
      setBusy(true);
      const res = await action();
      setNotice(res.message);
      setMissing(res.missingSalary ?? []);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const post = (path: string) => () =>
    apiFetch<RunResult>(path, { method: "POST", body: JSON.stringify({ month }) });

  function publish() {
    if (!window.confirm(`Publish ${drafts} payslip${drafts === 1 ? "" : "s"} for ${formatMonth(month)}?\n\nEmployees will be able to see them, and they can no longer be changed.`)) return;
    act(post("/api/payroll/publish"));
  }

  function remove(p: PayslipRow) {
    if (!window.confirm(`Delete the draft payslip of ${p.employeeName}?`)) return;
    act(() => apiFetch<RunResult>(`/api/payroll/${p._id}`, { method: "DELETE" }));
  }

  return (
    <div className="space-y-6">
      <Card title="Monthly Payroll">
        <div className="p-5 flex flex-col md:flex-row md:items-end gap-4">
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1">Month</span>
            <input type="month" max={thisMonth} value={month} onChange={(e) => setMonth(e.target.value)} className={`${inputClass} md:!w-48`} />
          </label>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={busy || !month} onClick={() => act(post("/api/payroll/run"))} className={primaryButtonClass}>
              {busy ? "Working..." : drafts || published ? "Re-run Payroll" : "Run Payroll"}
            </button>
            <button type="button" disabled={busy || !drafts} onClick={publish} className={secondaryButtonClass}>
              Publish {drafts ? `${drafts} Draft${drafts === 1 ? "" : "s"}` : "Drafts"}
            </button>
            {(drafts > 0 || published > 0) && (
              <a href={`/api/payroll?month=${month}&format=csv`} className={secondaryButtonClass}>Export CSV</a>
            )}
          </div>
        </div>
        <p className="px-5 pb-4 -mt-1 text-xs text-slate-500">
          Running payroll creates draft payslips from each employee&apos;s salary, with loss of pay for days marked
          Absent, unpaid leave and days before joining. Re-run after fixing attendance; published payslips never change.
        </p>
      </Card>

      {notice && <Alert tone="success">{notice}</Alert>}
      {missing.length > 0 && (
        <Alert tone="info">
          No salary is set for: {missing.join(", ")}. Set it from the employee&apos;s profile (Salary tab), then re-run payroll.
        </Alert>
      )}
      {(error || loadError) && <Alert tone="error">{error || loadError}</Alert>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Drafts" value={drafts} tone={drafts ? "amber" : "default"} />
        <StatCard label="Published" value={published} tone="green" />
        <StatCard label="Total Gross" value={<span className="text-lg">{formatMoney(grossTotal)}</span>} />
        <StatCard label="Total Net Pay" value={<span className="text-lg">{formatMoney(netTotal)}</span>} />
      </div>

      <Card
        title={`Payslips · ${month ? formatMonth(month) : ""}`}
        actions={
          <input type="search" placeholder="Search name or ID" value={q} onChange={(e) => setQ(e.target.value)} className={`${inputClass} !w-56 !py-1.5`} />
        }
      >
        {!data?.payslips.length ? (
          <p className="p-5 text-sm text-slate-500">
            {loading ? "Loading..." : q ? "No payslips match your search." : "No payroll has been run for this month yet."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  {["Employee", "Paid Days", "Gross", "Loss of Pay", "Deductions", "Net Pay", "Status", ""].map((h) => (
                    <th key={h} className="px-5 py-3 text-left font-semibold whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                {data.payslips.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <Link href={`/dashboard/employees/${p.employee}`} className="font-medium text-slate-900 hover:text-blue-800 hover:underline">
                        {p.employeeName}
                      </Link>
                      <p className="text-xs text-slate-500">{p.employeeCode}{p.department ? ` · ${p.department}` : ""}</p>
                    </td>
                    <td className="px-5 py-3 tabular-nums whitespace-nowrap">{p.paidDays} / {p.workingDays}</td>
                    <td className="px-5 py-3 tabular-nums">{formatMoney(p.gross)}</td>
                    <td className="px-5 py-3 tabular-nums whitespace-nowrap">
                      {p.lopDays ? <span className="text-red-700">{formatMoney(p.lopDeduction)} <span className="text-xs">({p.lopDays}d)</span></span> : "—"}
                    </td>
                    <td className="px-5 py-3 tabular-nums">{formatMoney(p.totalDeductions)}</td>
                    <td className="px-5 py-3 tabular-nums font-semibold text-slate-900">{formatMoney(p.net)}</td>
                    <td className="px-5 py-3"><StatusBadge status={p.status} /></td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="flex justify-end gap-4 font-medium">
                        <a href={pdfUrl(p._id)} target="_blank" rel="noopener" className="text-blue-800 hover:underline">PDF</a>
                        {p.status === "Draft" && (
                          <button type="button" disabled={busy} onClick={() => remove(p)} className="text-red-700 hover:underline">Delete</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.total > data.payslips.length && (
              <p className="px-5 py-3 text-xs text-slate-500 border-t border-slate-200">
                Showing the first {data.payslips.length} of {data.total}. Search to narrow the list, or export the CSV for all.
              </p>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
