
"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import { RemarkNote } from "@/components/performance/EmployeeDailyPerformance";
import {
  Alert,
  Card,
  formatDate,
  StatusBadge,
} from "@/components/ui";

type GoalStatus = "In Progress" | "Completed";
type DisplayStatus = "In Progress" | "Completed" | "Overdue";

type EmployeeDetails = {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
};

type DailyGoal = {
  _id: string;
  employee: EmployeeDetails | null;
  title: string;
  description?: string;
  date: string;
  status: GoalStatus;
  displayStatus: DisplayStatus;
  completedAt?: string | null;
  managerRemark?: string;
  remarkBy?: { name: string } | null;
  remarkAt?: string;
  createdAt: string;
  updatedAt: string;
};

type GoalsResponse = {
  success: boolean;
  goals: DailyGoal[];
  today: string;
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong";
}

export default function HRDailyGoalsManagement() {
  const [goals, setGoals] = useState<DailyGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const loadGoals = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiFetch<GoalsResponse>(
        "/api/performance/daily-goals",
        { cache: "no-store" }
      );

      setGoals(response.goals);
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
    apiFetch<GoalsResponse>("/api/performance/daily-goals", { cache: "no-store" })
      .then(
        (response) => {
          if (active) setGoals(response.goals);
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

  const filteredGoals = goals.filter((goal) => {
    const employee = goal.employee;

    const searchText = [
      goal.title,
      goal.description || "",
      employee?.firstName || "",
      employee?.lastName || "",
      employee?.employeeId || "",
      employee?.email || "",
    ]
      .join(" ")
      .toLowerCase();

    const matchesSearch = searchText.includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === "All" || goal.displayStatus === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const inProgressCount = goals.filter(
    (goal) => goal.displayStatus === "In Progress"
  ).length;

  const completedCount = goals.filter(
    (goal) => goal.displayStatus === "Completed"
  ).length;

  const overdueCount = goals.filter(
    (goal) => goal.displayStatus === "Overdue"
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          Employee Daily Goals
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Monitor daily goals submitted by employees and track their progress.
        </p>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Total Goals
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {goals.length}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            In Progress
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {inProgressCount}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Completed
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {completedCount}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Overdue
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {overdueCount}
          </p>
        </div>
      </div>

      <Card title={`All Employee Goals (${filteredGoals.length})`}>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search employee, ID, email, or goal..."
            className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
          />

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-500"
          >
            <option value="All">All statuses</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Overdue">Overdue</option>
          </select>

          <button
            type="button"
            onClick={() => void loadGoals()}
            disabled={loading}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {loading ? (
          <p className="p-5 text-sm text-slate-500">
            Loading employee daily goals...
          </p>
        ) : filteredGoals.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">
            {goals.length === 0
              ? "No employee goals have been submitted yet."
              : "No goals match your search or selected status."}
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredGoals.map((goal) => {
              const employee = goal.employee;

              return (
                <div key={goal._id} className="space-y-3 p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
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

                    <StatusBadge status={goal.displayStatus} />
                  </div>

                  <div className="rounded-lg bg-slate-50 p-4">
                    <h4 className="text-sm font-semibold text-slate-900">
                      {goal.title}
                    </h4>

                    {goal.description && (
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                        {goal.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
                    <span>Goal date: {formatDate(goal.date)}</span>
                    <span>Submitted: {formatDate(goal.createdAt)}</span>
                    <span>Last updated: {formatDate(goal.updatedAt)}</span>

                    {goal.completedAt && (
                      <span>
                        Completed: {formatDate(goal.completedAt)}
                      </span>
                    )}
                  </div>

                  {goal.managerRemark && <RemarkNote goal={goal} />}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
