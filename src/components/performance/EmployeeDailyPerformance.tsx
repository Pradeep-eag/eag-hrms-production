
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

type GoalStatus = "In Progress" | "Completed";
type DisplayStatus = "In Progress" | "Completed" | "Overdue";

type DailyGoal = {
  _id: string;
  title: string;
  description?: string;
  date: string;
  status: GoalStatus;
  completedAt?: string | null;
  displayStatus?: DisplayStatus;
  managerRemark?: string;
  remarkBy?: { name: string } | null;
  remarkAt?: string;
};

type GoalsResponse = {
  success: boolean;
  goals: DailyGoal[];
  today: string;
};

type CreateGoalResponse = {
  success: boolean;
  message: string;
  goal: DailyGoal;
};

type CompleteGoalResponse = {
  success: boolean;
  message: string;
  goal: DailyGoal;
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong";
}

export default function EmployeeDailyPerformance() {
  const [goals, setGoals] = useState<DailyGoal[]>([]);
  const [today, setToday] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadGoals = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiFetch<GoalsResponse>(
        "/api/performance/daily-goals?mine=1",
        { cache: "no-store" }
      );

      setGoals(response.goals);
      setToday(response.today);
      setDate((currentDate) => currentDate || response.today);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // First load: state is only set in the callbacks (loading already starts as true).
  // loadGoals above is used to reload after a change.
  useEffect(() => {
    let active = true;
    apiFetch<GoalsResponse>("/api/performance/daily-goals?mine=1", { cache: "no-store" })
      .then(
        (response) => {
          if (!active) return;
          setGoals(response.goals);
          setToday(response.today);
          setDate((currentDate) => currentDate || response.today);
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

  const getDisplayStatus = (goal: DailyGoal): DisplayStatus => {
    if (goal.status === "Completed") return "Completed";
    if (today && goal.date < today) return "Overdue";
    return "In Progress";
  };

  const inProgressGoals = goals.filter(
    (goal) => getDisplayStatus(goal) === "In Progress"
  );

  const completedGoals = goals.filter(
    (goal) => getDisplayStatus(goal) === "Completed"
  );

  const overdueGoals = goals.filter(
    (goal) => getDisplayStatus(goal) === "Overdue"
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!title.trim()) {
      setError("Please enter a goal title.");
      return;
    }

    if (!date) {
      setError("Please select a goal date.");
      return;
    }

    setSaving(true);

    try {
      const response = await apiFetch<CreateGoalResponse>(
        "/api/performance/daily-goals",
        {
          method: "POST",
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            date,
          }),
        }
      );

      setTitle("");
      setDescription("");
      setSuccess(response.message || "Daily goal added successfully.");
      await loadGoals();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleComplete(goalId: string) {
    setError("");
    setSuccess("");
    setCompletingId(goalId);

    try {
      const response = await apiFetch<CompleteGoalResponse>(
        `/api/performance/daily-goals/${goalId}`,
        { method: "PATCH" }
      );

      setSuccess(response.message || "Goal marked as completed.");
      await loadGoals();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setCompletingId(null);
    }
  }

  function renderGoalList(items: DailyGoal[], emptyMessage: string) {
    if (items.length === 0) {
      return (
        <p className="px-5 py-6 text-sm text-slate-500">
          {emptyMessage}
        </p>
      );
    }

    return (
      <div className="divide-y divide-slate-100">
        {items.map((goal) => {
          const status = getDisplayStatus(goal);

          return (
            <div
              key={goal._id}
              className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {goal.title}
                  </h3>
                  <StatusBadge status={status} />
                </div>

                {goal.description && (
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
                    {goal.description}
                  </p>
                )}

                <p className="mt-2 text-xs text-slate-500">
                  Goal date: {formatDate(goal.date)}
                </p>

                {goal.managerRemark && <RemarkNote goal={goal} />}
              </div>

              {status !== "Completed" && (
                <button
                  type="button"
                  onClick={() => void handleComplete(goal._id)}
                  disabled={completingId !== null}
                  className="shrink-0 self-start rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {completingId === goal._id
                    ? "Updating..."
                    : "Mark as completed"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          My Daily Goals
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Plan your work, track your progress, and complete your daily goals.
        </p>
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      {success && <Alert tone="success">{success}</Alert>}

      <Card title="Add a Daily Goal">
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label
              htmlFor="goal-title"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Goal title <span className="text-red-600">*</span>
            </label>
            <input
              id="goal-title"
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={150}
              required
              placeholder="What do you want to accomplish?"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-slate-400">
              Maximum 150 characters.
            </p>
          </div>

          <div>
            <label
              htmlFor="goal-description"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Description (optional)
            </label>
            <textarea
              id="goal-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="Add some details about this goal..."
              className={inputClass}
            />
          </div>

          <div className="max-w-xs">
            <label
              htmlFor="goal-date"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Goal date <span className="text-red-600">*</span>
            </label>
            <input
              id="goal-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
              className={inputClass}
            />
          </div>

          <button
            type="submit"
            disabled={saving || loading}
            className={primaryButtonClass}
          >
            {saving ? "Adding..." : "Add Goal"}
          </button>
        </form>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            In Progress
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {inProgressGoals.length}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Completed
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {completedGoals.length}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Overdue
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {overdueGoals.length}
          </p>
        </div>
      </div>

      {loading ? (
        <Card title="Your Goals">
          <p className="p-5 text-sm text-slate-500">
            Loading your daily goals...
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          <Card title={`In Progress (${inProgressGoals.length})`}>
            {renderGoalList(
              inProgressGoals,
              "You have no goals currently in progress."
            )}
          </Card>

          <Card title={`Overdue (${overdueGoals.length})`}>
            {renderGoalList(
              overdueGoals,
              "You have no overdue goals."
            )}
          </Card>

          <Card title={`Completed (${completedGoals.length})`}>
            {renderGoalList(
              completedGoals,
              "You have not completed any goals yet."
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

// The manager's feedback on a goal (shared with the team view)
export function RemarkNote({
  goal,
}: {
  goal: { managerRemark?: string; remarkBy?: { name: string } | null; remarkAt?: string };
}) {
  return (
    <div className="mt-3 rounded-md border-l-2 border-blue-800 bg-slate-50 px-3 py-2">
      <p className="text-xs font-medium text-slate-500">
        Manager remark{goal.remarkBy?.name ? ` · ${goal.remarkBy.name}` : ""}
        {goal.remarkAt ? ` · ${formatDate(goal.remarkAt)}` : ""}
      </p>
      <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-700">{goal.managerRemark}</p>
    </div>
  );
}
