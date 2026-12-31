"use client";

import { useState } from "react";
import {
  Alert,
  Card,
  StatusBadge,
  dangerButtonClass,
  formatDate,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  EmptyState,
} from "@/components/ui";
import {
  formatLeaveAppliedAt,
  type LeaveRequest,
} from "@/components/leave/types";
import { LEAVE_STATUSES } from "@/lib/leave";
import { apiFetch } from "@/lib/client-api";
import { useApiData } from "@/lib/use-api-data";

// HR: everyone's leave. Manager: their team's.
// Two steps: the reporting manager decides first, then HR / Super Admin.
// The server says per request whether this user may decide it now (canDecide).
// A rejection needs a reason. Team Manager: their team's leave, view only.
export default function LeaveRequests({
  title = "Leave Requests",
  initialStatus = "Pending",
  onShowCalendar,
}: {
  title?: string;
  initialStatus?: string;
  // Opens the team calendar at this leave, to see who else is off
  onShowCalendar?: (date: string, leaveId: string) => void;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const params = new URLSearchParams({ page: String(page), limit: "20" });
  if (status) params.set("status", status);
  if (q.trim()) params.set("q", q.trim());
  const { data, error: loadError, reload } = useApiData<{ leaves: LeaveRequest[]; total: number; limit: number }>(
    `/api/leaves?${params}`
  );
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  async function decide(id: string, action: "approve" | "reject") {
    setError("");
    setNotice("");
    if (action === "reject" && !(remarks[id] ?? "").trim()) {
      setError("Please write the reason for rejecting this leave");
      return;
    }
    try {
      setBusyId(id);
      const res = await apiFetch<{ message: string }>(`/api/leaves/${id}/${action}`, {
        method: "PUT",
        body: JSON.stringify({ remarks: remarks[id] ?? "" }),
      });
      setNotice(res.message);
      setRemarks((r) => ({ ...r, [id]: "" }));
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update request");
    } finally {
      setBusyId("");
    }
  }

  return (
    <Card title={title}>
      <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4 border-b border-slate-200">
        <input
          aria-label="Search employee"
          placeholder="Search name or employee ID"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          className={inputClass}
        />
        <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={inputClass}>
          {LEAVE_STATUSES.map((s) => <option key={s}>{s}</option>)}
          <option value="">All statuses</option>
        </select>
      </div>

      <div className="p-6 space-y-4">
        {notice && <Alert tone="success">{notice}</Alert>}
        {(error || loadError) && <Alert tone="error">{error || loadError}</Alert>}

        {!data?.leaves.length ? (
          <EmptyState>No {status ? `${status.toLowerCase()} ` : ""}leave requests.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {data.leaves.map((l) => {
              const canDecide = Boolean(l.canDecide);
              return (
                <li key={l._id} className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-2">
                    <div className="flex-1 text-sm">
                      <p className="font-medium text-slate-900">
                        {l.employee ? `${l.employee.firstName} ${l.employee.lastName} (${l.employee.employeeId})` : "—"}
                      </p>
                      <p className="text-slate-700">
                        {l.leaveType?.name} · {formatDate(l.startDate)} – {formatDate(l.endDate)} · {l.days} day(s)
                      </p>
                      <p className="text-slate-500">Reason: {l.reason}</p>
                      <p className="text-xs text-slate-500">
  Applied on: {formatLeaveAppliedAt(l.createdAt)}
</p>
                      {l.managerRemarks && l.status === "Pending" && (
                        <p className="text-slate-500">Manager&apos;s remarks: {l.managerRemarks}</p>
                      )}
                      {l.remarks && (
                        <p className="text-slate-500">
                          {l.status === "Rejected" ? "Reason for rejection" : "Remarks"}: {l.remarks}
                        </p>
                      )}
                      {onShowCalendar && (l.status === "Pending" || l.status === "Approved") && (
                        <button type="button" onClick={() => onShowCalendar(l.startDate, l._id)} className="mt-1 text-sm font-medium text-blue-800 hover:underline">
                          View on team calendar
                        </button>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge status={l.status} />
                      {l.awaiting && <span className="text-xs text-slate-500">{l.awaiting}</span>}
                    </div>
                  </div>

                  {canDecide && (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        aria-label="Remarks"
                        placeholder="Remarks (required to reject)"
                        maxLength={500}
                        value={remarks[l._id] ?? ""}
                        onChange={(e) => setRemarks((r) => ({ ...r, [l._id]: e.target.value }))}
                        className={`${inputClass} flex-1`}
                      />
                      <button type="button" disabled={busyId === l._id} onClick={() => decide(l._id, "approve")} className={primaryButtonClass}>
                        Approve
                      </button>
                      <button type="button" disabled={busyId === l._id} onClick={() => decide(l._id, "reject")} className={dangerButtonClass}>
                        Reject
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {pages > 1 && (
          <div className="flex items-center justify-end gap-3 text-sm">
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className={secondaryButtonClass}>Previous</button>
            <span className="text-slate-500">Page {page} of {pages}</span>
            <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className={secondaryButtonClass}>Next</button>
          </div>
        )}
      </div>
    </Card>
  );
}