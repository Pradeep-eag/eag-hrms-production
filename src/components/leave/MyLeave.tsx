"use client";

import { useState } from "react";
import { Alert, Card, Field, StatusBadge, formatDate, inputClass, primaryButtonClass } from "@/components/ui";
import { istDate } from "@/lib/attendance";
import { apiFetch } from "@/lib/client-api";
import type { LeaveBalance } from "@/lib/leave-balance";
import { datesBetween, isWeekend } from "@/lib/leave";
import { describeRules, policyWarnings } from "@/lib/leave-policy";
import { useApiData } from "@/lib/use-api-data";
import {
  formatLeaveAppliedAt,
  type LeaveRequest,
} from "@/components/leave/types";

// The logged-in employee's balance, application form and history
export default function MyLeave() {
  const today = istDate();
  const year = today.slice(0, 4);
  const balances = useApiData<{ balances: LeaveBalance[] }>(`/api/leaves/balance?year=${year}`);
  const history = useApiData<{ leaves: LeaveRequest[] }>("/api/leaves?mine=1&limit=50");

  const [form, setForm] = useState({ leaveType: "", startDate: "", endDate: "", reason: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  function refresh() {
    balances.reload();
    history.reload();
  }

  async function apply(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      setBusy(true);
      const res = await apiFetch<{ message: string }>("/api/leaves", { method: "POST", body: JSON.stringify(form) });
      setNotice(`${res.message}. Your manager or HR will review it.`);
      setForm({ leaveType: "", startDate: "", endDate: "", reason: "" });
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply for leave");
    } finally {
      setBusy(false);
    }
  }

  async function cancel(leave: LeaveRequest) {
    if (!window.confirm(`Cancel your ${leave.leaveType?.name ?? ""} leave from ${formatDate(leave.startDate)}?`)) return;
    setError("");
    setNotice("");
    try {
      await apiFetch(`/api/leaves/${leave._id}/cancel`, { method: "PUT" });
      setNotice("Leave cancelled.");
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to cancel leave");
    }
  }

  const types = balances.data?.balances ?? [];
  const selected = types.find((b) => b.leaveType === form.leaveType);
  // Rough day count for the reminders only (the server counts holidays exactly)
  const roughDays =
    form.startDate && form.endDate && form.endDate >= form.startDate
      ? datesBetween(form.startDate, form.endDate).filter((d) => selected?.countCalendarDays || !isWeekend(d)).length
      : 0;
  const warnings = selected ? policyWarnings(selected, form.startDate, today, roughDays) : [];

  return (
    <div className="space-y-6">
      {notice && <Alert tone="success">{notice}</Alert>}
      {(error || balances.error) && <Alert tone="error">{error || balances.error}</Alert>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {types.length === 0 && !balances.loading && (
          <p className="col-span-full text-sm text-slate-500">No leave types have been set up yet. Ask HR to add them.</p>
        )}
        {types.map((b) => (
          <div key={b.leaveType} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <p className="text-sm text-slate-500">{b.name}</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">{b.remaining}</p>
            <p className="mt-1 text-xs text-slate-500">
              of {b.annualQuota} left in {year}
              {b.pending > 0 && ` · ${b.pending} pending`}
            </p>
            {b.carriedForward > 0 && (
              <p className="mt-0.5 text-xs text-emerald-700">incl. {b.carriedForward} carried forward</p>
            )}
            {b.isPaid === false && <p className="mt-0.5 text-xs text-amber-800">Unpaid</p>}
          </div>
        ))}
      </div>

      <Card title="Apply for Leave">
        <form onSubmit={apply} className="p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Leave type" htmlFor="lv-type" required>
              <select id="lv-type" value={form.leaveType} onChange={set("leaveType")} className={inputClass} required>
                <option value="">Select type</option>
                {types.map((b) => (
                  <option key={b.leaveType} value={b.leaveType}>
                    {b.name} ({b.remaining} left)
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Start date" htmlFor="lv-start" required>
              <input id="lv-start" type="date" value={form.startDate} onChange={set("startDate")} className={inputClass} required />
            </Field>
            <Field label="End date" htmlFor="lv-end" required>
              <input id="lv-end" type="date" min={form.startDate} value={form.endDate} onChange={set("endDate")} className={inputClass} required />
            </Field>
          </div>
          <Field label="Reason" htmlFor="lv-reason" required>
            <input id="lv-reason" maxLength={500} value={form.reason} onChange={set("reason")} className={inputClass} required />
          </Field>
          {selected && describeRules(selected).length > 0 && (
            <p className="text-xs text-slate-600">
              <span className="font-medium">{selected.name}:</span> {describeRules(selected).join(" · ")}
            </p>
          )}
          {warnings.map((w) => (
            <Alert key={w} tone="info">{w}</Alert>
          ))}
          <p className="text-xs text-slate-500">
            {selected?.countCalendarDays
              ? "Every calendar day is counted for this leave, including weekends and holidays."
              : "Weekends and company holidays are not counted."}
          </p>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy ? "Applying..." : "Apply"}
          </button>
        </form>
      </Card>

      <Card title="My Leave History">
        {!history.data?.leaves.length ? (
          <p className="p-6 text-sm text-slate-500">{history.loading ? "Loading..." : "No leave applied yet."}</p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {history.data.leaves.map((l) => {
              const cancellable = l.status === "Pending" || (l.status === "Approved" && l.startDate > today);
              return (
                <li key={l._id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 text-sm">
                    <p className="font-medium text-slate-900">
                      {l.leaveType?.name} · {formatDate(l.startDate)} – {formatDate(l.endDate)} · {l.days} day(s)
                    </p>
                    <p className="text-slate-500">{l.reason}</p>
                    <p className="text-xs text-slate-500">
  Applied on: {formatLeaveAppliedAt(l.createdAt)}
</p>
                    {l.remarks && (
                      <p className={l.status === "Rejected" ? "text-red-700" : "text-slate-500"}>
                        {l.status === "Rejected" ? "Reason for rejection" : "Remarks"}: {l.remarks}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-start sm:items-end gap-1">
                    <StatusBadge status={l.status} />
                    {l.awaiting && <span className="text-xs text-slate-500">{l.awaiting}</span>}
                  </div>
                  {cancellable && (
                    <button type="button" onClick={() => cancel(l)} className="text-sm font-medium text-red-600 hover:underline">
                      Cancel
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}