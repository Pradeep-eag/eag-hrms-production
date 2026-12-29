
"use client";

import { useState } from "react";
import { useCurrentUser } from "@/components/CurrentUserProvider";
import {
  Alert,
  Card,
  Field,
  StatusBadge,
  formatDate,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  EmptyState,
} from "@/components/ui";
import { formatDuration, formatTime, istDate } from "@/lib/attendance";
import { apiFetch } from "@/lib/client-api";
import { useApiData } from "@/lib/use-api-data";
import {
  describeChange,
  type AttendanceRecord,
  type CorrectionRequest,
} from "@/components/attendance/types";

// Shared attendance card used on the Dashboard and Attendance page.
export function TodayAttendanceCard() {
  const { employeeId } = useCurrentUser();
  const today = istDate();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const todayData = useApiData<{ records: AttendanceRecord[] }>(
    `/api/attendance?employee=${employeeId}&from=${today}&to=${today}`
  );

  const record = todayData.data?.records[0];

  async function mark(action: "check-in" | "check-out") {
    setError("");
    setNotice("");

    try {
      setBusy(true);

      const res = await apiFetch<{ message: string }>(
        `/api/attendance/${action}`,
        { method: "POST" }
      );

      setNotice(res.message);
      todayData.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {notice && <Alert tone="success">{notice}</Alert>}
      {(error || todayData.error) && (
        <Alert tone="error">{error || todayData.error}</Alert>
      )}

      <Card title="Today's Attendance">
        <div className="p-6 flex flex-col md:flex-row md:items-center gap-6">
          <div className="grid grid-cols-3 gap-6 flex-1">
            <Stat label="Check In" value={formatTime(record?.checkIn)} />
            <Stat label="Check Out" value={formatTime(record?.checkOut)} />
            <Stat
              label="Working Hours"
              value={formatDuration(record?.checkIn, record?.checkOut)}
            />
          </div>

          <div className="flex gap-3">
            {!record?.checkIn ? (
              <button
                type="button"
                disabled={busy || todayData.loading}
                onClick={() => mark("check-in")}
                className={primaryButtonClass}
              >
                {busy ? "Please wait..." : "Check In"}
              </button>
            ) : !record.checkOut ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => mark("check-out")}
                className={primaryButtonClass}
              >
                {busy ? "Please wait..." : "Check Out"}
              </button>
            ) : (
              <p className="text-sm text-green-700 font-medium">
                Done for today
              </p>
            )}
          </div>
        </div>
      </Card>
    </>
  );
}

// The logged-in employee's own attendance history and correction requests.
export default function MyAttendance() {
  const { employeeId } = useCurrentUser();
  const today = istDate();
  const [month, setMonth] = useState(today.slice(0, 7));

  const history = useApiData<{ records: AttendanceRecord[] }>(
    `/api/attendance?employee=${employeeId}&month=${month}&limit=31`
  );

  const requests = useApiData<{ corrections: CorrectionRequest[] }>(
    "/api/attendance/corrections?mine=1"
  );

  return (
    <div className="space-y-6">
      <TodayAttendanceCard />

      <Card
        title="My Attendance History"
        actions={
          <input
            type="month"
            aria-label="Month"
            value={month}
            max={today.slice(0, 7)}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className={`${inputClass} w-auto`}
          />
        }
      >
        <AttendanceTable
          records={history.data?.records}
          loading={history.loading}
        />
      </Card>

      <CorrectionForm onSubmitted={requests.reload} />

      <Card title="My Correction Requests">
        {!requests.data?.corrections.length ? (
          <EmptyState>No correction requests yet.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-200">
            {requests.data.corrections.map((c) => (
              <li
                key={c._id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-2"
              >
                <div className="flex-1 text-sm">
                  <p className="font-medium text-slate-900">
                    {formatDate(c.date)} · {describeChange(c)}
                  </p>
                  <p className="text-slate-500">{c.reason}</p>
                  {c.reviewRemarks && (
                    <p className="text-slate-500">
                      Remarks: {c.reviewRemarks}
                    </p>
                  )}
                </div>
                <StatusBadge status={c.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function CorrectionForm({ onSubmitted }: { onSubmitted: () => void }) {
  const [form, setForm] = useState({
    date: "",
    checkIn: "",
    checkOut: "",
    reason: "",
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const set =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");

    try {
      setBusy(true);

      await apiFetch("/api/attendance/corrections", {
        method: "POST",
        body: JSON.stringify(form),
      });

      setNotice("Request submitted. HR or your manager will review it.");
      setForm({
        date: "",
        checkIn: "",
        checkOut: "",
        reason: "",
      });

      onSubmitted();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to submit request"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Request a Correction">
      <form onSubmit={submit} className="p-6 space-y-4">
        <p className="text-sm text-slate-500">
          Forgot to check in or out? Ask for the day to be corrected.
        </p>

        {notice && <Alert tone="success">{notice}</Alert>}
        {error && <Alert tone="error">{error}</Alert>}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label="Date" htmlFor="cr-date" required>
            <input
              id="cr-date"
              type="date"
              max={istDate()}
              value={form.date}
              onChange={set("date")}
              className={inputClass}
              required
            />
          </Field>

          <Field label="Check In" htmlFor="cr-in" required>
            <input
              id="cr-in"
              type="time"
              value={form.checkIn}
              onChange={set("checkIn")}
              className={inputClass}
              required
            />
          </Field>

          <Field label="Check Out" htmlFor="cr-out">
            <input
              id="cr-out"
              type="time"
              value={form.checkOut}
              onChange={set("checkOut")}
              className={inputClass}
            />
          </Field>
        </div>

        <Field label="Reason" htmlFor="cr-reason" required>
          <input
            id="cr-reason"
            maxLength={500}
            value={form.reason}
            onChange={set("reason")}
            className={inputClass}
            required
          />
        </Field>

        <button
          type="submit"
          disabled={busy}
          className={secondaryButtonClass}
        >
          {busy ? "Submitting..." : "Submit Request"}
        </button>
      </form>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}

export function AttendanceTable({
  records,
  loading,
  showEmployee = false,
  onEdit,
}: {
  records?: AttendanceRecord[];
  loading: boolean;
  showEmployee?: boolean;
  onEdit?: (record: AttendanceRecord) => void;
}) {
  if (!records) {
    return (
      <p className="p-6 text-sm text-slate-500">
        {loading ? "Loading..." : "No records."}
      </p>
    );
  }

  if (records.length === 0) {
    return <EmptyState>No attendance records for this period.</EmptyState>;
  }

  const headings = [
    ...(showEmployee ? ["Employee"] : []),
    "Date",
    "Check In",
    "Check Out",
    "Working Hours",
    "Status",
    ...(onEdit ? [""] : []),
  ];

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-slate-50">
          <tr>
            {headings.map((h, i) => (
              <th
                key={i}
                className="px-6 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="divide-y divide-slate-200">
          {records.map((r) => (
            <tr
              key={r._id}
              className="hover:bg-slate-50 transition text-sm text-slate-700"
            >
              {showEmployee && (
                <td className="px-6 py-3 whitespace-nowrap">
                  {r.employee
                    ? `${r.employee.firstName} ${r.employee.lastName} (${r.employee.employeeId})`
                    : "—"}
                </td>
              )}

              <td className="px-6 py-3 whitespace-nowrap">
                {formatDate(r.date)}
              </td>
              <td className="px-6 py-3 whitespace-nowrap">
                {formatTime(r.checkIn)}
              </td>
              <td className="px-6 py-3 whitespace-nowrap">
                {formatTime(r.checkOut)}
              </td>
              <td className="px-6 py-3 whitespace-nowrap">
                {formatDuration(r.checkIn, r.checkOut)}
              </td>
              <td className="px-6 py-3">
                <StatusBadge status={r.status} />
              </td>

              {onEdit && (
                <td className="px-6 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onEdit(r)}
                    className="text-blue-800 hover:underline font-medium"
                  >
                    Edit
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
