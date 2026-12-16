"use client";

import { useState } from "react";
import { Alert, Field, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import { LIMITS, MAX_KPIS, RATING_LABELS } from "@/lib/performance-review";
import type { Review } from "@/components/performance/reviews/ReviewDetails";

type KpiDraft = { name: string; target: string; result: string; rating: string };
type FormState = {
  employee: string;
  title: string;
  periodStart: string;
  periodEnd: string;
  goals: string;
  kpis: KpiDraft[];
  managerFeedback: string;
  overallComments: string;
  rating: string;
};

export type EmployeeOption = { _id: string; employeeId: string; firstName: string; lastName: string };

const emptyKpi = (): KpiDraft => ({ name: "", target: "", result: "", rating: "" });

function initialState(review?: Review): FormState {
  return {
    employee: review?.employee?._id ?? "",
    title: review?.title ?? "",
    periodStart: review?.periodStart ?? "",
    periodEnd: review?.periodEnd ?? "",
    goals: review?.goals ?? "",
    kpis: review?.kpis.length
      ? review.kpis.map((k) => ({ name: k.name, target: k.target, result: k.result, rating: k.rating ? String(k.rating) : "" }))
      : [emptyKpi()],
    managerFeedback: review?.managerFeedback ?? "",
    overallComments: review?.overallComments ?? "",
    rating: review?.rating ? String(review.rating) : "",
  };
}

function RatingSelect({ id, value, onChange, label }: { id: string; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <select id={id} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
      <option value="">Not rated</option>
      {[5, 4, 3, 2, 1].map((n) => (
        <option key={n} value={n}>{n} – {RATING_LABELS[n]}</option>
      ))}
    </select>
  );
}

// Create a review (choose the employee) or edit a Draft
export default function ReviewForm({
  review,
  employees,
  onSaved,
  onCancel,
}: {
  review?: Review;
  employees: EmployeeOption[];
  onSaved: (message: string) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<FormState>(() => initialState(review));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const setKpi = (i: number, patch: Partial<KpiDraft>) =>
    setForm((f) => ({ ...f, kpis: f.kpis.map((k, j) => (j === i ? { ...k, ...patch } : k)) }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    try {
      setBusy(true);
      const body = JSON.stringify({ ...form, rating: form.rating || null });
      const res = await apiFetch<{ message: string }>(
        review ? `/api/performance/reviews/${review._id}` : "/api/performance/reviews",
        { method: review ? "PUT" : "POST", body }
      );
      onSaved(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save the review");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {review ? (
          <Field label="Employee" htmlFor="rv-emp">
            <input id="rv-emp" disabled value={review.employee ? `${review.employee.firstName} ${review.employee.lastName} (${review.employee.employeeId})` : ""} className={inputClass} />
          </Field>
        ) : (
          <Field label="Employee" htmlFor="rv-emp" required>
            <select id="rv-emp" value={form.employee} onChange={set("employee")} className={inputClass} required>
              <option value="">{employees.length ? "Select employee" : "No employees you can review"}</option>
              {employees.map((e) => (
                <option key={e._id} value={e._id}>{e.firstName} {e.lastName} ({e.employeeId})</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Review title" htmlFor="rv-title" required>
          <input id="rv-title" maxLength={LIMITS.title} placeholder="Q4 2026 Review" value={form.title} onChange={set("title")} className={inputClass} required />
        </Field>
        <Field label="Period from" htmlFor="rv-from" required>
          <input id="rv-from" type="date" value={form.periodStart} onChange={set("periodStart")} className={inputClass} required />
        </Field>
        <Field label="Period to" htmlFor="rv-to" required>
          <input id="rv-to" type="date" min={form.periodStart || undefined} value={form.periodEnd} onChange={set("periodEnd")} className={inputClass} required />
        </Field>
      </div>

      <Field label="Goals for the period" htmlFor="rv-goals">
        <textarea id="rv-goals" rows={3} maxLength={LIMITS.goals} value={form.goals} onChange={set("goals")} className={inputClass} placeholder="What the employee was expected to achieve" />
      </Field>

      <fieldset>
        <legend className="text-sm font-medium text-slate-700 mb-2">KPIs</legend>
        <div className="space-y-2">
          <div className="hidden md:grid grid-cols-[2fr_1fr_2fr_1.3fr_auto] gap-2 text-xs font-medium text-slate-500">
            <span>KPI</span><span>Target</span><span>Result</span><span>Rating</span><span className="w-6" />
          </div>
          {form.kpis.map((k, i) => (
            <div key={i} className="grid grid-cols-1 md:grid-cols-[2fr_1fr_2fr_1.3fr_auto] gap-2 rounded-md border border-slate-200 p-2 md:border-0 md:p-0">
              <input aria-label="KPI name" placeholder="e.g. Tickets resolved" maxLength={LIMITS.kpiName} value={k.name} onChange={(e) => setKpi(i, { name: e.target.value })} className={inputClass} />
              <input aria-label="KPI target" placeholder="e.g. 50" maxLength={LIMITS.kpiTarget} value={k.target} onChange={(e) => setKpi(i, { target: e.target.value })} className={inputClass} />
              <input aria-label="KPI result" placeholder="e.g. 56, ahead of target" maxLength={LIMITS.kpiResult} value={k.result} onChange={(e) => setKpi(i, { result: e.target.value })} className={inputClass} />
              <RatingSelect id={`rv-kpi-${i}`} label="KPI rating" value={k.rating} onChange={(v) => setKpi(i, { rating: v })} />
              <button type="button" aria-label="Remove KPI" onClick={() => setForm((f) => ({ ...f, kpis: f.kpis.filter((_, j) => j !== i) }))} className="px-2 text-slate-400 hover:text-red-700">✕</button>
            </div>
          ))}
          {form.kpis.length < MAX_KPIS && (
            <button type="button" onClick={() => setForm((f) => ({ ...f, kpis: [...f.kpis, emptyKpi()] }))} className="text-sm font-medium text-blue-800 hover:underline">
              + Add KPI
            </button>
          )}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Manager feedback" htmlFor="rv-mf">
          <textarea id="rv-mf" rows={4} maxLength={LIMITS.feedback} value={form.managerFeedback} onChange={set("managerFeedback")} className={inputClass} placeholder="Strengths, areas to improve" />
        </Field>
        <Field label="Overall comments" htmlFor="rv-oc">
          <textarea id="rv-oc" rows={4} maxLength={LIMITS.feedback} value={form.overallComments} onChange={set("overallComments")} className={inputClass} placeholder="Summary and next steps" />
        </Field>
      </div>

      <div className="md:w-1/2">
        <Field label="Overall rating" htmlFor="rv-rating">
          <RatingSelect id="rv-rating" label="Overall rating" value={form.rating} onChange={(v) => setForm((f) => ({ ...f, rating: v }))} />
        </Field>
      </div>

      <p className="text-xs text-slate-500">
        Saved reviews stay as drafts that only reviewers can see. An overall rating and manager feedback are needed before you share it with the employee.
      </p>
      <div className="flex gap-3">
        <button type="submit" disabled={busy} className={primaryButtonClass}>{busy ? "Saving..." : "Save Draft"}</button>
        <button type="button" onClick={onCancel} className={secondaryButtonClass}>Cancel</button>
      </div>
    </form>
  );
}
