
"use client";

import { useCurrentUser } from "@/components/CurrentUserProvider";
import EmployeeDailyPerformance from "@/components/performance/EmployeeDailyPerformance";
import HRDailyGoalsManagement from "@/components/performance/HRDailyGoalsManagement";
import EmployeeFeedbackForm from "@/components/performance/EmployeeFeedbackForm";
import HRFeedbackManagement from "@/components/performance/HRFeedbackManagement";
import TeamGoals from "@/components/performance/TeamGoals";

export default function PerformancePage() {
  const user = useCurrentUser();

  if (user.role === "EMPLOYEE") {
    return (
      <div className="space-y-8 p-4 sm:p-8">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Performance
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track your daily goals, monitor your progress, and share feedback
            with HR.
          </p>
        </div>

        <EmployeeDailyPerformance />

        <EmployeeFeedbackForm />
      </div>
    );
  }

  if (user.role === "HR" || user.role === "SUPER_ADMIN") {
  return (
    <div className="space-y-8 p-4 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">
          Performance
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Monitor employee daily goals, review progress, and support employee
          development.
        </p>
      </div>

      <HRDailyGoalsManagement />

      <HRFeedbackManagement />
    </div>
  );
}

  // Manager: their own goals, plus their team's goals with remarks (spec 2.3)
  return (
    <div className="space-y-8 p-4 sm:p-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">
          Performance
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Track your own goals, follow your team&apos;s progress and give
          feedback on their work.
        </p>
      </div>

      <TeamGoals />

      <EmployeeDailyPerformance />
    </div>
  );
}
