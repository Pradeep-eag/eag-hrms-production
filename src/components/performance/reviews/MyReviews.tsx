"use client";

import { useState } from "react";
import { Alert, Card, Field, inputClass, primaryButtonClass } from "@/components/ui";
import { apiFetch } from "@/lib/client-api";
import { LIMITS } from "@/lib/performance-review";
import { useApiData } from "@/lib/use-api-data";
import ReviewDetails, { RatingStars, ReviewStatusBadge, periodLabel, type Review } from "@/components/performance/reviews/ReviewDetails";

// The signed-in employee's shared reviews; they respond to acknowledge one
export default function MyReviews() {
  const { data, error: loadError, loading, reload } = useApiData<{ reviews: Review[] }>("/api/performance/reviews?mine=1");
  const [openId, setOpenId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const reviews = data?.reviews ?? [];
  const waiting = reviews.filter((r) => r.status === "Shared").length;

  async function acknowledge(event: React.FormEvent, r: Review) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      setBusy(true);
      const res = await apiFetch<{ message: string }>(`/api/performance/reviews/${r._id}/acknowledge`, {
        method: "POST",
        body: JSON.stringify({ employeeFeedback: feedback }),
      });
      setNotice(res.message);
      setFeedback("");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save your feedback");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="My Performance Reviews"
      actions={waiting > 0 && <span className="text-xs font-medium text-amber-800">{waiting} waiting for your response</span>}
    >
      {(notice || error || loadError) && (
        <div className="p-5 pb-0 space-y-3">
          {notice && <Alert tone="success">{notice}</Alert>}
          {(error || loadError) && <Alert tone="error">{error || loadError}</Alert>}
        </div>
      )}
      {!reviews.length ? (
        <p className="p-5 text-sm text-slate-500">{loading ? "Loading..." : "You have no performance reviews yet."}</p>
      ) : (
        <ul className="divide-y divide-slate-200">
          {reviews.map((r) => {
            const open = openId === r._id;
            return (
              <li key={r._id}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => { setOpenId(open ? null : r._id); setFeedback(""); setError(""); }}
                  className="w-full px-5 py-4 text-left hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">{r.title}</p>
                    <p className="text-sm text-slate-600">{periodLabel(r)}</p>
                  </div>
                  <RatingStars rating={r.rating} />
                  <ReviewStatusBadge status={r.status} />
                  <span aria-hidden className="text-slate-400">{open ? "▴" : "▾"}</span>
                </button>
                {open && (
                  <div className="px-5 pb-5 space-y-5">
                    <ReviewDetails review={r} />
                    {r.status === "Shared" && (
                      <form onSubmit={(e) => acknowledge(e, r)} className="rounded-md border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                        <Field label="Your feedback on this review" htmlFor={`ack-${r._id}`} required>
                          <textarea
                            id={`ack-${r._id}`}
                            rows={4}
                            maxLength={LIMITS.feedback}
                            value={feedback}
                            onChange={(e) => setFeedback(e.target.value)}
                            className={inputClass}
                            placeholder="Your comments, anything you agree or disagree with, support you need"
                            required
                          />
                        </Field>
                        <p className="text-xs text-slate-500">Submitting acknowledges the review. Your feedback cannot be changed afterwards.</p>
                        <button type="submit" disabled={busy} className={primaryButtonClass}>
                          {busy ? "Submitting..." : "Submit & Acknowledge"}
                        </button>
                      </form>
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
