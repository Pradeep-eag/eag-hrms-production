"use client";

import Link from "next/link";
import { useState } from "react";
import { useCurrentUser } from "@/components/CurrentUserProvider";
import { Alert, Card, StatusBadge, formatDate, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { RemarkNote } from "@/components/performance/EmployeeDailyPerformance";
import { apiFetch } from "@/lib/client-api";
import { useApiData } from "@/lib/use-api-data";

type TeamGoal = {
  _id: string;
  employee: { _id: string; employeeId: string; firstName: string; lastName: string } | null;
  title: string;
  description?: string;
  date: string;
  displayStatus: "In Progress" | "Completed" | "Overdue";
  completedAt?: string | null;
  managerRemark?: string;
  remarkBy?: { name: string } | null;
  remarkAt?: string;
};

const STATUSES = ["All", "In Progress", "Overdue", "Completed"] as const;
const MAX_REMARK = 500;

// Manager: the daily goals of their direct reports, with a remark on each
// (spec 2.3: view team performance and provide feedback)
export default function TeamGoals() {
  const me = useCurrentUser();
  const { data, error: loadError, loading, reload } = useApiData<{ goals: TeamGoal[] }>("/api/performance/daily-goals");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("All");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // The API returns the manager's own goals too; those are shown in "My Daily Goals"
  const teamGoals = (data?.goals ?? []).filter((g) => g.employee && g.employee._id !== me.employeeId);
  const term = search.trim().toLowerCase();
  const shown = teamGoals.filter((g) => {
    if (status !== "All" && g.displayStatus !== status) return false;
    if (!term) return true;
    const e = g.employee!;
    return [e.firstName, e.lastName, e.employeeId, g.title].some((v) => v.toLowerCase().includes(term));
  });
  const count = (s: TeamGoal["displayStatus"]) => teamGoals.filter((g) => g.displayStatus === s).length;

  async function saveRemark(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setError("");
    setNotice("");
    try {
      setBusy(true);
      const res = await apiFetch<{ message: string }>(`/api/performance/daily-goals/${editing.id}/remark`, {
        method: "PUT",
        body: JSON.stringify({ remark: editing.text }),
      });
      setNotice(res.message);
      setEditing(null);
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save remark");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="My Team's Goals"
      actions={
        <span className="text-xs text-slate-500">
          {count("In Progress")} in progress · {count("Overdue")} overdue · {count("Completed")} completed
        </span>
      }
    >
      <div className="p-5 space-y-4">
        {notice && <Alert tone="success">{notice}</Alert>}
        {(error || loadError) && <Alert tone="error">{error || loadError}</Alert>}

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="search"
            aria-label="Search team goals"
            placeholder="Search name, employee ID or goal..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={inputClass}
          />
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => setStatus(e.target.value as (typeof STATUSES)[number])}
            className={`${inputClass} sm:!w-44`}
          >
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>

      {!shown.length ? (
        <p className="px-5 pb-5 text-sm text-slate-500">
          {loading
            ? "Loading..."
            : teamGoals.length
              ? "No goals match your filters."
              : "Your team has not added any goals yet."}
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 border-t border-slate-200">
          {shown.map((g) => {
            const e = g.employee!;
            const isEditing = editing?.id === g._id;
            return (
              <li key={g._id} className="px-5 py-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">
                      <Link href={`/dashboard/employees/${e._id}`} className="font-medium text-slate-700 hover:text-blue-800 hover:underline">
                        {e.firstName} {e.lastName}
                      </Link>{" "}
                      · {e.employeeId} · {formatDate(g.date)}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{g.title}</h3>
                      <StatusBadge status={g.displayStatus} />
                    </div>
                    {g.description && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{g.description}</p>}
                    {g.managerRemark && !isEditing && <RemarkNote goal={g} />}
                  </div>
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => {
                        setNotice("");
                        setError("");
                        setEditing({ id: g._id, text: g.managerRemark ?? "" });
                      }}
                      className="shrink-0 text-sm font-medium text-blue-800 hover:underline"
                    >
                      {g.managerRemark ? "Edit remark" : "Add remark"}
                    </button>
                  )}
                </div>

                {isEditing && (
                  <form onSubmit={saveRemark} className="mt-3 space-y-2">
                    <textarea
                      aria-label={`Remark for ${e.firstName}`}
                      rows={3}
                      maxLength={MAX_REMARK}
                      autoFocus
                      placeholder="Feedback for the employee, e.g. Good progress, add test cases next."
                      value={editing.text}
                      onChange={(ev) => setEditing({ id: g._id, text: ev.target.value })}
                      className={inputClass}
                    />
                    <div className="flex items-center gap-3">
                      <button type="submit" disabled={busy} className={primaryButtonClass}>
                        {busy ? "Saving..." : editing.text.trim() ? "Save Remark" : "Remove Remark"}
                      </button>
                      <button type="button" onClick={() => setEditing(null)} className={secondaryButtonClass}>Cancel</button>
                      <span className="ml-auto text-xs text-slate-400">{editing.text.length}/{MAX_REMARK}</span>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
