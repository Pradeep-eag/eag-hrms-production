"use client";

import { useState } from "react";
import { Alert, Card, StatusBadge, dangerButtonClass, formatDate, inputClass, primaryButtonClass } from "@/components/ui";
import type { CorrectionRequest } from "@/components/attendance/types";
import { describeChange } from "@/components/attendance/types";
import { apiFetch } from "@/lib/client-api";
import { useApiData } from "@/lib/use-api-data";

// Correction requests HR (all) or a manager (their team) can approve or reject
export default function CorrectionReview() {
  const [status, setStatus] = useState("Pending");
  const { data, error: loadError, reload } = useApiData<{ corrections: CorrectionRequest[] }>(
    `/api/attendance/corrections${status ? `?status=${status}` : ""}`
  );
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function decide(id: string, action: "approve" | "reject") {
    setError("");
    setNotice("");
    try {
      setBusyId(id);
      const res = await apiFetch<{ message: string }>(`/api/attendance/corrections/${id}`, {
        method: "PUT",
        body: JSON.stringify({ action, remarks: remarks[id] ?? "" }),
      });
      setNotice(res.message);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update request");
    } finally {
      setBusyId("");
    }
  }

  const corrections = data?.corrections ?? [];

  return (
    <Card
      title="Correction Requests"
      actions={
        <select aria-label="Request status" value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputClass} w-auto`}>
          <option value="Pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
          <option value="">All</option>
        </select>
      }
    >
      <div className="p-6 space-y-4">
        {notice && <Alert tone="success">{notice}</Alert>}
        {(error || loadError) && <Alert tone="error">{error || loadError}</Alert>}

        {corrections.length === 0 ? (
          <p className="text-sm text-slate-500">No {status.toLowerCase()} requests.</p>
        ) : (
          <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {corrections.map((c) => (
              <li key={c._id} className="p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start gap-2">
                  <div className="flex-1 text-sm">
                    <p className="font-medium text-slate-900">
                      {c.employee ? `${c.employee.firstName} ${c.employee.lastName} (${c.employee.employeeId})` : "—"}
                    </p>
                    <p className="text-slate-700">
                      {formatDate(c.date)} · {describeChange(c)}
                    </p>
                    <p className="text-slate-500">Reason: {c.reason}</p>
                    {c.requestedBy && <p className="text-slate-500">Requested by: {c.requestedBy.name}</p>}
                    {c.reviewRemarks && <p className="text-slate-500">Remarks: {c.reviewRemarks}</p>}
                  </div>
                  <StatusBadge status={c.status} />
                </div>

                {c.status === "Pending" && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      aria-label="Remarks"
                      placeholder="Remarks (optional)"
                      maxLength={500}
                      value={remarks[c._id] ?? ""}
                      onChange={(e) => setRemarks((r) => ({ ...r, [c._id]: e.target.value }))}
                      className={`${inputClass} flex-1`}
                    />
                    <button type="button" disabled={busyId === c._id} onClick={() => decide(c._id, "approve")} className={primaryButtonClass}>
                      Approve
                    </button>
                    <button type="button" disabled={busyId === c._id} onClick={() => decide(c._id, "reject")} className={dangerButtonClass}>
                      Reject
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
