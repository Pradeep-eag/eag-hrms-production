
"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { apiFetch } from "@/lib/client-api";
import {
  Alert,
  Card,
  formatDate,
  inputClass,
  primaryButtonClass,
  StatusBadge,
} from "@/components/ui";

type FeedbackCategory = "General" | "Suggestion" | "Concern";
type FeedbackStatus = "Pending" | "Reviewed";

type EmployeeFeedback = {
  _id: string;
  category: FeedbackCategory;
  message: string;
  hrReply?: string;
  repliedAt?: string;
  status: FeedbackStatus;
  createdAt: string;
};

type FeedbackListResponse = {
  success: boolean;
  feedback: EmployeeFeedback[];
};

type SubmitFeedbackResponse = {
  success: boolean;
  message: string;
  feedback: {
    id: string;
    category: FeedbackCategory;
    message: string;
    status: FeedbackStatus;
    createdAt: string;
  };
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong";
}

export default function EmployeeFeedbackForm() {
  const [category, setCategory] = useState<FeedbackCategory>("General");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [feedbackHistory, setFeedbackHistory] = useState<EmployeeFeedback[]>([]);

  const loadFeedbackHistory = useCallback(async () => {
    setLoadingHistory(true);

    try {
      const response = await apiFetch<FeedbackListResponse>(
        "/api/performance/employee-feedback",
        { cache: "no-store" }
      );

      setFeedbackHistory(response.feedback);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  // First load: state is only set in the callbacks (loading already starts as true).
  // loadFeedbackHistory above is used to reload after a change.
  useEffect(() => {
    let active = true;
    apiFetch<FeedbackListResponse>("/api/performance/employee-feedback", { cache: "no-store" })
      .then(
        (response) => {
          if (active) setFeedbackHistory(response.feedback);
        },
        (err) => {
          if (active) setError(errorMessage(err));
        }
      )
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const trimmedMessage = message.trim();

    if (!trimmedMessage) {
      setError("Please enter your feedback message.");
      return;
    }

    if (trimmedMessage.length > 2000) {
      setError("Feedback cannot be longer than 2000 characters.");
      return;
    }

    setSaving(true);

    try {
      const response = await apiFetch<SubmitFeedbackResponse>(
        "/api/performance/employee-feedback",
        {
          method: "POST",
          body: JSON.stringify({
            category,
            message: trimmedMessage,
          }),
        }
      );

      setMessage("");
      setCategory("General");
      setSuccess(
        response.message || "Your feedback has been submitted successfully."
      );

      await loadFeedbackHistory();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card title="Share Feedback with HR">
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <p className="text-sm text-slate-500">
            Share your suggestions, concerns, or general feedback with the HR
            team. Your feedback will be sent directly to HR.
          </p>

          {error && <Alert tone="error">{error}</Alert>}
          {success && <Alert tone="success">{success}</Alert>}

          <div>
            <label
              htmlFor="employee-feedback-category"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Feedback category
            </label>

            <select
              id="employee-feedback-category"
              value={category}
              onChange={(event) =>
                setCategory(event.target.value as FeedbackCategory)
              }
              className={inputClass}
            >
              <option value="General">General</option>
              <option value="Suggestion">Suggestion</option>
              <option value="Concern">Concern</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="employee-feedback-message"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Your feedback <span className="text-red-600">*</span>
            </label>

            <textarea
              id="employee-feedback-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={2000}
              rows={5}
              required
              placeholder="Write your feedback here..."
              className={inputClass}
            />

            <p className="mt-1 text-xs text-slate-400">
              {message.length}/2000 characters
            </p>
          </div>

          <button
            type="submit"
            disabled={saving}
            className={primaryButtonClass}
          >
            {saving ? "Submitting..." : "Submit Feedback"}
          </button>
        </form>
      </Card>

      <Card title={`My Feedback History (${feedbackHistory.length})`}>
        {loadingHistory ? (
          <p className="p-5 text-sm text-slate-500">
            Loading your feedback history...
          </p>
        ) : feedbackHistory.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">
            You have not submitted any feedback yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {feedbackHistory.map((item) => (
              <div key={item._id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                    {item.category}
                  </span>

                  <StatusBadge status={item.status} />
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Your feedback
                  </p>
                  <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                    {item.message}
                  </p>
                </div>

                {item.hrReply ? (
                  <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-blue-700">
                      Reply from HR
                    </p>

                    <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {item.hrReply}
                    </p>

                    {item.repliedAt && (
                      <p className="mt-2 text-xs text-slate-500">
                        Replied: {formatDate(item.repliedAt)}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-amber-600">
                    HR has not replied to this feedback yet.
                  </p>
                )}

                <p className="text-xs text-slate-400">
                  Submitted: {formatDate(item.createdAt)}
                </p>
              </div>
            ))}
          </div>
        )}

        {!loadingHistory && (
          <div className="flex justify-end border-t border-slate-100 p-4">
            <button
              type="button"
              onClick={() => void loadFeedbackHistory()}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Refresh History
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}
