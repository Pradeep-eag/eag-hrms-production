"use client";

import { formatDate } from "@/components/ui";
import { RATING_LABELS, type Kpi, type ReviewStatus } from "@/lib/performance-review";

export type Review = {
  _id: string;
  employee: { _id: string; employeeId: string; firstName: string; lastName: string } | null;
  title: string;
  periodStart: string;
  periodEnd: string;
  goals?: string;
  kpis: Kpi[];
  managerFeedback?: string;
  overallComments?: string;
  rating?: number | null;
  employeeFeedback?: string;
  status: ReviewStatus;
  createdBy?: { name: string } | null;
  sharedBy?: { name: string } | null;
  sharedAt?: string;
  acknowledgedAt?: string;
  updatedAt: string;
};

export const employeeName = (r: Review) =>
  r.employee ? `${r.employee.firstName} ${r.employee.lastName}` : "Unknown employee";

export const periodLabel = (r: Pick<Review, "periodStart" | "periodEnd">) =>
  `${formatDate(r.periodStart)} – ${formatDate(r.periodEnd)}`;

// Same look as StatusBadge: grey Draft, amber awaiting the employee, green done
export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  const { label, tone } = {
    Draft: { label: "Draft", tone: "bg-slate-50 text-slate-600 ring-slate-500/20" },
    Shared: { label: "Awaiting response", tone: "bg-amber-50 text-amber-800 ring-amber-600/25" },
    Acknowledged: { label: "Acknowledged", tone: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  }[status];
  return (
    <span className={`inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tone}`}>
      {label}
    </span>
  );
}

export function RatingStars({ rating }: { rating?: number | null }) {
  if (!rating) return <span className="text-slate-400">Not rated</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className="tracking-wider text-amber-500">
        {"★".repeat(rating)}
        <span className="text-slate-300">{"★".repeat(5 - rating)}</span>
      </span>
      <span className="text-sm text-slate-700">
        {rating}/5 · {RATING_LABELS[rating]}
      </span>
    </span>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-1.5">{title}</p>
      {children}
    </div>
  );
}

const Para = ({ text }: { text?: string }) =>
  text ? <p className="whitespace-pre-wrap text-sm text-slate-700">{text}</p> : <p className="text-sm text-slate-400">—</p>;

// Read-only view of a review, for reviewers and the reviewed employee
export default function ReviewDetails({ review }: { review: Review }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Section title="Review period"><p className="text-sm text-slate-800">{periodLabel(review)}</p></Section>
        <Section title="Overall rating"><RatingStars rating={review.rating} /></Section>
        <Section title="Reviewer">
          <p className="text-sm text-slate-800">
            {review.sharedBy?.name ?? review.createdBy?.name ?? "—"}
            {review.sharedAt && <span className="text-slate-500"> · shared {formatDate(review.sharedAt)}</span>}
          </p>
        </Section>
      </div>

      <Section title="Goals"><Para text={review.goals} /></Section>

      <Section title="KPIs">
        {review.kpis.length === 0 ? (
          <p className="text-sm text-slate-400">—</p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  {["KPI", "Target", "Result", "Rating"].map((h) => (
                    <th key={h} className="px-4 py-2 text-left font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                {review.kpis.map((k, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2 font-medium text-slate-900">{k.name}</td>
                    <td className="px-4 py-2">{k.target || "—"}</td>
                    <td className="px-4 py-2">{k.result || "—"}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{k.rating ? `${k.rating}/5` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Section title="Manager feedback"><Para text={review.managerFeedback} /></Section>
        <Section title="Overall comments"><Para text={review.overallComments} /></Section>
      </div>

      {review.status !== "Draft" && (
        <Section title="Employee feedback">
          {review.employeeFeedback ? (
            <div className="rounded-md border-l-2 border-blue-800 bg-slate-50 px-3 py-2">
              <p className="whitespace-pre-wrap text-sm text-slate-700">{review.employeeFeedback}</p>
              {review.acknowledgedAt && (
                <p className="mt-1 text-xs text-slate-500">Acknowledged {formatDate(review.acknowledgedAt)}</p>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-400">The employee has not responded yet.</p>
          )}
        </Section>
      )}
    </div>
  );
}
