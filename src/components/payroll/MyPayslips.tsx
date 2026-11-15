"use client";

import { Alert, Card, formatDate } from "@/components/ui";
import { formatMonth, formatMoney } from "@/lib/payroll";
import { useApiData } from "@/lib/use-api-data";
import { pdfUrl, type PayslipRow } from "@/components/payroll/types";

// The signed-in employee's published payslips
export default function MyPayslips() {
  const { data, error, loading } = useApiData<{ payslips: PayslipRow[] }>("/api/payroll?mine=1");
  const payslips = data?.payslips ?? [];

  return (
    <Card title="My Payslips">
      {error && <div className="p-5"><Alert tone="error">{error}</Alert></div>}
      {!payslips.length ? (
        <p className="p-5 text-sm text-slate-500">{loading ? "Loading..." : "No payslips have been published for you yet."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                {["Month", "Paid Days", "Gross", "Deductions", "Net Pay", "Published", ""].map((h) => (
                  <th key={h} className="px-5 py-3 text-left font-semibold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-slate-700">
              {payslips.map((p) => (
                <tr key={p._id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900 whitespace-nowrap">{formatMonth(p.month)}</td>
                  <td className="px-5 py-3 tabular-nums">{p.paidDays} / {p.workingDays}</td>
                  <td className="px-5 py-3 tabular-nums">{formatMoney(p.gross)}</td>
                  <td className="px-5 py-3 tabular-nums">{formatMoney(p.totalDeductions)}</td>
                  <td className="px-5 py-3 tabular-nums font-semibold text-slate-900">{formatMoney(p.net)}</td>
                  <td className="px-5 py-3 whitespace-nowrap">{formatDate(p.publishedAt)}</td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <div className="flex justify-end gap-4 font-medium">
                      <a href={pdfUrl(p._id)} target="_blank" rel="noopener" className="text-blue-800 hover:underline">View</a>
                      <a href={pdfUrl(p._id, true)} className="text-blue-800 hover:underline">Download</a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
