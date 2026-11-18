// Performance review helpers shared by the API and the UI (no database code here).
// Spec section 12: review period, goals, KPIs, manager feedback, employee
// feedback, rating and overall comments.
import { isDateString } from "@/lib/attendance";

// Draft: only reviewers see it and can edit it.
// Shared: the employee can see it and add their feedback.
// Acknowledged: the employee has responded; the review is final.
export const REVIEW_STATUSES = ["Draft", "Shared", "Acknowledged"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const RATING_LABELS: Record<number, string> = {
  1: "Needs Improvement",
  2: "Below Expectations",
  3: "Meets Expectations",
  4: "Exceeds Expectations",
  5: "Outstanding",
};

export const MAX_KPIS = 10;
export const LIMITS = { title: 100, kpiName: 100, kpiTarget: 100, kpiResult: 200, goals: 2000, feedback: 3000 };

export type Kpi = { name: string; target: string; result: string; rating: number | null };

export type ReviewInput = {
  title: string;
  periodStart: string;
  periodEnd: string;
  goals: string;
  kpis: Kpi[];
  managerFeedback: string;
  overallComments: string;
  rating: number | null;
};

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function rating(value: unknown, label: string): number | null | string {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 5) return `${label} must be a whole number from 1 to 5`;
  return n;
}

// Validates the reviewer's fields. Drafts may be incomplete; sharing needs
// more (see readyToShare).
export function validateReview(body: unknown): { data?: ReviewInput; error?: string } {
  const b = (body ?? {}) as Record<string, unknown>;

  const title = text(b.title);
  if (!title || title.length > LIMITS.title) return { error: `Title is required (max ${LIMITS.title} characters)` };
  if (!isDateString(b.periodStart) || !isDateString(b.periodEnd)) return { error: "Enter a valid review period" };
  if (b.periodEnd < b.periodStart) return { error: "The review period must end on or after it starts" };

  const goals = text(b.goals);
  if (goals.length > LIMITS.goals) return { error: `Goals can be at most ${LIMITS.goals} characters` };
  const managerFeedback = text(b.managerFeedback);
  if (managerFeedback.length > LIMITS.feedback) return { error: `Manager feedback can be at most ${LIMITS.feedback} characters` };
  const overallComments = text(b.overallComments);
  if (overallComments.length > LIMITS.feedback) return { error: `Overall comments can be at most ${LIMITS.feedback} characters` };

  const overall = rating(b.rating, "Overall rating");
  if (typeof overall === "string") return { error: overall };

  const rawKpis = b.kpis ?? [];
  if (!Array.isArray(rawKpis)) return { error: "KPIs must be a list" };
  if (rawKpis.length > MAX_KPIS) return { error: `At most ${MAX_KPIS} KPIs` };
  const kpis: Kpi[] = [];
  for (const raw of rawKpis) {
    const k = (raw ?? {}) as Record<string, unknown>;
    const name = text(k.name);
    const target = text(k.target);
    const result = text(k.result);
    if (!name && !target && !result && (k.rating === undefined || k.rating === null || k.rating === "")) continue; // empty row
    if (!name || name.length > LIMITS.kpiName) return { error: `Each KPI needs a name (max ${LIMITS.kpiName} characters)` };
    if (target.length > LIMITS.kpiTarget) return { error: `KPI "${name}": target is too long` };
    if (result.length > LIMITS.kpiResult) return { error: `KPI "${name}": result is too long` };
    const r = rating(k.rating, `KPI "${name}" rating`);
    if (typeof r === "string") return { error: r };
    kpis.push({ name, target, result, rating: r });
  }

  return {
    data: {
      title,
      periodStart: b.periodStart,
      periodEnd: b.periodEnd,
      goals,
      kpis,
      managerFeedback,
      overallComments,
      rating: overall,
    },
  };
}

// Returns why a review cannot be shared yet, or null when it can
export function readyToShare(r: Pick<ReviewInput, "rating" | "managerFeedback">): string | null {
  if (!r.rating) return "Give an overall rating before sharing the review";
  if (!r.managerFeedback) return "Write the manager feedback before sharing the review";
  return null;
}

export function validateEmployeeFeedback(body: unknown): { data?: string; error?: string } {
  const feedback = text((body as { employeeFeedback?: unknown } | null)?.employeeFeedback);
  if (!feedback) return { error: "Write your feedback on the review" };
  if (feedback.length > LIMITS.feedback) return { error: `Feedback can be at most ${LIMITS.feedback} characters` };
  return { data: feedback };
}
