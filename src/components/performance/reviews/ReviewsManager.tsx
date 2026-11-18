"use client";

import { useState } from "react";
import { useCurrentUser } from "@/components/CurrentUserProvider";
import { Alert, Card, dangerButtonClass, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import { useApiData } from "@/lib/use-api-data";
import ReviewDetails, {
  RatingStars,
  ReviewStatusBadge,
  employeeName,
  periodLabel,
  type Review,
} from "@/components/performance/reviews/ReviewDetails";
import ReviewForm, { type EmployeeOption } from "@/components/performance/reviews/ReviewForm";

const STATUS_FILTERS = ["All", "Draft", "Shared", "Acknowledged"] as const;

// HR and managers: write performance reviews, share them, follow responses
export default function ReviewsManager() {
  const me = useCurrentUser();
  const reviews = useApiData<{ reviews: Review[] }>("/api/performance/reviews");
  // The employee list is already scoped by the API (HR: all, manager: team + self)
  // shortcut: first 100 only; switch to a search box past that size
  const employees = useApiData<{ employees: (EmployeeOption & { employmentStatus: string })[] }>("/api/employees?limit=100");
  const reviewable = (employees.data?.employees ?? []).filter((e) => e._id !== me.employeeId && e.employmentStatus !== "Exited");

  const [mode, setMode] = useState<{ kind: "new" } | { kind: "edit"; id: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [status, setStatus] = useState<(typeof STATUS_FILTERS)[number]>("All");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const term = search.trim().toLowerCase();
  const list = (reviews.data?.reviews ?? []).filter(
    (r) =>
      (status === "All" || r.status === status) &&
      (!term || [employeeName(r), r.employee?.employeeId ?? "", r.title].some((v) => v.toLowerCase().includes(term)))
  );

  function done(message: string) {
    setMode(null);
    setError("");
    setNotice(message);
    reviews.reload();
  }

  async function act(r: Review, kind: "share" | "delete") {
    const question =
      kind === "share"
        ? `Share "${r.title}" with ${employeeName(r)}?\n\nThey will see it and can respond. It can no longer be edited.`
        : `Delete the draft "${r.title}" for ${employeeName(r)}?`;
    if (!window.confirm(question)) return;
    setError("");
    setNotice("");
    try {
      setBusy(true);
      const res = await apiFetch<{ message: string }>(
        kind === "share" ? `/api/performance/reviews/${r._id}/share` : `/api/performance/reviews/${r._id}`,
        { method: kind === "share" ? "POST" : "DELETE" }
      );
      done(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Performance Reviews"
      actions={
        !mode && (
          <button type="button" onClick={() => { setNotice(""); setMode({ kind: "new" }); }} className={primaryButtonClass}>
            New Review
          </button>
        )
      }
    >
      <div className="p-5 space-y-4">
        {notice && <Alert tone="success">{notice}</Alert>}
        {(error || reviews.error) && <Alert tone="error">{error || reviews.error}</Alert>}

        {mode?.kind === "new" && (
          <div className="rounded-md border border-slate-200 bg-slate-50/50 p-5">
            <h3 className="mb-4 font-semibold text-slate-900">New Performance Review</h3>
            <ReviewForm employees={reviewable} onSaved={done} onCancel={() => setMode(null)} />
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <input type="search" aria-label="Search reviews" placeholder="Search employee or review title..." value={search} onChange={(e) => setSearch(e.target.value)} className={inputClass} />
          <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as (typeof STATUS_FILTERS)[number])} className={`${inputClass} sm:!w-48`}>
            {STATUS_FILTERS.map((s) => <option key={s} value={s}>{s === "Shared" ? "Awaiting response" : s}</option>)}
          </select>
        </div>
      </div>

      {!list.length ? (
        <p className="px-5 pb-5 text-sm text-slate-500">
          {reviews.loading ? "Loading..." : reviews.data?.reviews.length ? "No reviews match your filters." : "No performance reviews yet. Click New Review to start one."}
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 border-t border-slate-200">
          {list.map((r) => {
            const open = openId === r._id;
            const editing = mode?.kind === "edit" && mode.id === r._id;
            return (
              <li key={r._id}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => { setOpenId(open ? null : r._id); if (editing) setMode(null); }}
                  className="w-full px-5 py-4 text-left hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {employeeName(r)} <span className="font-normal text-slate-500">· {r.employee?.employeeId}</span>
                    </p>
                    <p className="text-sm text-slate-600">{r.title} · {periodLabel(r)}</p>
                  </div>
                  <RatingStars rating={r.rating} />
                  <ReviewStatusBadge status={r.status} />
                  <span aria-hidden className="text-slate-400">{open ? "▴" : "▾"}</span>
                </button>

                {open && (
                  <div className="px-5 pb-5">
                    {editing ? (
                      <ReviewForm review={r} employees={reviewable} onSaved={done} onCancel={() => setMode(null)} />
                    ) : (
                      <>
                        <ReviewDetails review={r} />
                        {r.status === "Draft" && (
                          <div className="mt-5 flex flex-wrap gap-3">
                            <button type="button" disabled={busy} onClick={() => { setNotice(""); setMode({ kind: "edit", id: r._id }); }} className={secondaryButtonClass}>Edit Draft</button>
                            <button type="button" disabled={busy} onClick={() => act(r, "share")} className={primaryButtonClass}>Share with Employee</button>
                            <button type="button" disabled={busy} onClick={() => act(r, "delete")} className={dangerButtonClass}>Delete Draft</button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
