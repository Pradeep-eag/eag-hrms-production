
"use client";

import { useCallback, useEffect, useState } from "react";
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
type FeedbackAction = "edit" | "reply";

type EmployeeDetails = {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
};

type EmployeeFeedback = {
  _id: string;
  employee: EmployeeDetails | null;
  category: FeedbackCategory;
  message: string;
  hrReply?: string;
  repliedAt?: string;
  status: FeedbackStatus;
  createdAt: string;
};

type FeedbackResponse = {
  success: boolean;
  feedback: EmployeeFeedback[];
};

type UpdateResponse = {
  success: boolean;
  message: string;
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong";
}

export default function HRFeedbackManagement() {
  const [feedback, setFeedback] = useState<EmployeeFeedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<FeedbackAction | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiFetch<FeedbackResponse>(
        "/api/performance/employee-feedback",
        { cache: "no-store" }
      );

      setFeedback(response.feedback);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // First load: state is only set in the callbacks (loading already starts as true).
  // loadFeedback above is used to reload after a change.
  useEffect(() => {
    let active = true;
    apiFetch<FeedbackResponse>("/api/performance/employee-feedback", { cache: "no-store" })
      .then(
        (response) => {
          if (active) setFeedback(response.feedback);
        },
        (err) => {
          if (active) setError(errorMessage(err));
        }
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function startAction(item: EmployeeFeedback, action: FeedbackAction) {
    setError("");
    setSuccess("");
    setActiveId(item._id);
    setActiveAction(action);
    setDraft(action === "edit" ? item.message : "");
  }

  function cancelAction() {
    setActiveId(null);
    setActiveAction(null);
    setDraft("");
  }

  async function handleUpdate(feedbackId: string) {
    setError("");
    setSuccess("");

    if (!draft.trim()) {
      setError(
        activeAction === "edit"
          ? "Please enter the edited feedback message."
          : "Please enter your reply."
      );
      return;
    }

    setSaving(true);

    try {
      const response = await apiFetch<UpdateResponse>(
        "/api/performance/employee-feedback",
        {
          method: "PATCH",
          body: JSON.stringify({
            id: feedbackId,
            action: activeAction,
            message: draft.trim(),
          }),
        }
      );

      setSuccess(response.message);
      cancelAction();
      await loadFeedback();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const pendingCount = feedback.filter(
    (item) => item.status === "Pending"
  ).length;

  const reviewedCount = feedback.filter(
    (item) => item.status === "Reviewed"
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          Employee Feedback
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Review employee feedback, edit pending messages, and reply directly
          to employees.
        </p>
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      {success && <Alert tone="success">{success}</Alert>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Pending Feedback
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {pendingCount}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Reviewed Feedback
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {reviewedCount}
          </p>
        </div>
      </div>

      <Card title={`Submitted Feedback (${feedback.length})`}>
        {loading ? (
          <p className="p-5 text-sm text-slate-500">
            Loading employee feedback...
          </p>
        ) : feedback.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">
            No employee feedback has been submitted yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {feedback.map((item) => {
              const employee = item.employee;
              const isActive = activeId === item._id;

              return (
                <div key={item._id} className="space-y-4 p-5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h3 className="font-semibold text-slate-900">
                        {employee
                          ? `${employee.firstName} ${employee.lastName}`
                          : "Employee record unavailable"}
                      </h3>

                      {employee && (
                        <div className="mt-1 space-y-0.5 text-xs text-slate-500">
                          <p>Employee ID: {employee.employeeId}</p>
                          <p>Email: {employee.email}</p>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                        {item.category}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Employee&apos;s feedback
                    </p>
                    <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {item.message}
                    </p>
                  </div>

                  {item.hrReply && (
                    <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-blue-700">
                        HR reply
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
                  )}

                  <p className="text-xs text-slate-400">
                    Submitted: {formatDate(item.createdAt)}
                  </p>

                  {item.status === "Pending" && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => startAction(item, "edit")}
                        disabled={saving}
                        className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                      >
                        Edit Message
                      </button>

                      <button
                        type="button"
                        onClick={() => startAction(item, "reply")}
                        disabled={saving}
                        className={primaryButtonClass}
                      >
                        Reply to Employee
                      </button>
                    </div>
                  )}

                  {isActive && activeAction && (
                    <div className="space-y-3 rounded-lg border border-slate-200 p-4">
                      <label
                        htmlFor={`feedback-${activeAction}-${item._id}`}
                        className="block text-sm font-medium text-slate-700"
                      >
                        {activeAction === "edit"
                          ? "Edit employee feedback"
                          : "Write your reply to the employee"}
                      </label>

                      <textarea
                        id={`feedback-${activeAction}-${item._id}`}
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        maxLength={2000}
                        rows={5}
                        className={inputClass}
                        placeholder={
                          activeAction === "edit"
                            ? "Edit the feedback message..."
                            : "Write your reply..."
                        }
                      />

                      <p className="text-xs text-slate-400">
                        {draft.length}/2000 characters
                      </p>

                      {activeAction === "reply" && (
                        <p className="text-xs text-slate-500">
                          Sending this reply will mark the feedback as
                          Reviewed and make your reply visible to this
                          employee.
                        </p>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleUpdate(item._id)}
                          disabled={saving}
                          className={primaryButtonClass}
                        >
                          {saving
                            ? "Saving..."
                            : activeAction === "edit"
                              ? "Save Changes"
                              : "Send Reply"}
                        </button>

                        <button
                          type="button"
                          onClick={cancelAction}
                          disabled={saving}
                          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {!loading && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void loadFeedback()}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Refresh Feedback
          </button>
        </div>
      )}
    </div>
  );
}
