"use client";

import { useState } from "react";
import { useCan } from "@/components/CurrentUserProvider";
import { Alert, Card, Field, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { AttendanceTable } from "@/components/attendance/MyAttendance";
import type { AttendanceRecord } from "@/components/attendance/types";
import { ATTENDANCE_STATUSES, istDate, istTime } from "@/lib/attendance";
import { apiFetch } from "@/lib/client-api";
import { useApiData } from "@/lib/use-api-data";

type EmployeeOption = { _id: string; employeeId: string; firstName: string; lastName: string };

// HR: everyone's attendance. Manager: their team's. Filters, export, and HR
// change requests (every change is approved in Correction Requests first).
export default function TeamAttendance() {
  const can = useCan();
  const canManage = can("attendance.manage");
  const [q, setQ] = useState("");
  const [month, setMonth] = useState(istDate().slice(0, 7));
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Partial<EditForm> | null>(null);
  const [notice, setNotice] = useState("");

  const params = new URLSearchParams({ month, page: String(page), limit: "50" });
  if (q.trim()) params.set("q", q.trim());
  if (status) params.set("status", status);
  const { data, error, loading } = useApiData<{ records: AttendanceRecord[]; total: number; limit: number }>(
    `/api/attendance?${params}`
  );

  const exportParams = new URLSearchParams(params);
  exportParams.delete("page");
  exportParams.delete("limit");
  exportParams.set("format", "csv");

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); };

  return (
    <div className="space-y-6">
      {canManage && editing && (
        <EditAttendance
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setNotice("Change sent to Correction Requests. Attendance updates once it is approved.");
          }}
        />
      )}
      {notice && <Alert tone="success">{notice}</Alert>}

      <Card
        title="Employee Attendance"
        actions={
          <div className="flex flex-wrap gap-2">
            {canManage && (
              <button type="button" onClick={() => { setNotice(""); setEditing({}); }} className={secondaryButtonClass}>
                Request Change
              </button>
            )}
            {canManage && (
              <a href={`/api/attendance?${exportParams}`} className={secondaryButtonClass}>
                Export CSV
              </a>
            )}
          </div>
        }
      >
        <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-4 border-b border-slate-200">
          <input
            aria-label="Search employee"
            placeholder="Search name or employee ID"
            value={q}
            onChange={(e) => resetPage(setQ)(e.target.value)}
            className={inputClass}
          />
          <input
            type="month"
            aria-label="Month"
            value={month}
            onChange={(e) => e.target.value && resetPage(setMonth)(e.target.value)}
            className={inputClass}
          />
          <select aria-label="Status" value={status} onChange={(e) => resetPage(setStatus)(e.target.value)} className={inputClass}>
            <option value="">All statuses</option>
            {ATTENDANCE_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>

        {error && <div className="p-6"><Alert tone="error">{error}</Alert></div>}

        <AttendanceTable
          records={data?.records}
          loading={loading}
          showEmployee
          onEdit={
            canManage
              ? (r) => {
                  setNotice("");
                  setEditing({
                    employee: r.employee?._id ?? "",
                    date: r.date,
                    status: r.status,
                    checkIn: r.checkIn ? istTime(r.checkIn) : "",
                    checkOut: r.checkOut ? istTime(r.checkOut) : "",
                  });
                }
              : undefined
          }
        />

        {pages > 1 && (
          <div className="p-4 flex items-center justify-end gap-3 text-sm border-t border-slate-200">
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className={secondaryButtonClass}>Previous</button>
            <span className="text-slate-500">Page {page} of {pages}</span>
            <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className={secondaryButtonClass}>Next</button>
          </div>
        )}
      </Card>
    </div>
  );
}

type EditForm = { employee: string; date: string; status: string; checkIn: string; checkOut: string; reason: string };

function EditAttendance({
  initial,
  onClose,
  onSaved,
}: {
  initial: Partial<EditForm>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<EditForm>({
    employee: "", date: istDate(), status: "Present", checkIn: "", checkOut: "", reason: "", ...initial,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // shortcut: loads the first 100 employees only; switch to a search box past that size
  const employees = useApiData<{ employees: EmployeeOption[] }>("/api/employees?limit=100");
  const set = (key: keyof EditForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    try {
      setBusy(true);
      await apiFetch("/api/attendance/corrections", { method: "POST", body: JSON.stringify(form) });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send request");
    } finally {
      setBusy(false);
    }
  }

  const present = form.status === "Present";

  return (
    <Card title="Request Attendance Change">
      <form onSubmit={save} className="p-6 space-y-4">
        <p className="text-sm text-slate-500">
          The change is sent to Correction Requests and applied only after it is approved.
        </p>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <Field label="Employee" htmlFor="ed-emp" required className="md:col-span-2">
            <select id="ed-emp" value={form.employee} onChange={set("employee")} className={inputClass} required>
              <option value="">Select employee</option>
              {employees.data?.employees.map((e) => (
                <option key={e._id} value={e._id}>{e.firstName} {e.lastName} ({e.employeeId})</option>
              ))}
            </select>
          </Field>
          <Field label="Date" htmlFor="ed-date" required>
            <input id="ed-date" type="date" max={istDate()} value={form.date} onChange={set("date")} className={inputClass} required />
          </Field>
          <Field label="Status" htmlFor="ed-status" required className="md:col-span-2">
            <select id="ed-status" value={form.status} onChange={set("status")} className={inputClass}>
              {ATTENDANCE_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          {present && (
            <>
              <Field label="Check In" htmlFor="ed-in" required>
                <input id="ed-in" type="time" value={form.checkIn} onChange={set("checkIn")} className={inputClass} required />
              </Field>
              <Field label="Check Out" htmlFor="ed-out">
                <input id="ed-out" type="time" value={form.checkOut} onChange={set("checkOut")} className={inputClass} />
              </Field>
            </>
          )}
        </div>
        <Field label="Reason" htmlFor="ed-reason" required>
          <input id="ed-reason" maxLength={500} value={form.reason} onChange={set("reason")} className={inputClass} required />
        </Field>
        <div className="flex gap-3">
          <button type="submit" disabled={busy} className={primaryButtonClass}>{busy ? "Sending..." : "Send for Approval"}</button>
          <button type="button" onClick={onClose} className={secondaryButtonClass}>Cancel</button>
        </div>
      </form>
    </Card>
  );
}
