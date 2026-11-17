
"use client";

import { useCurrentUser } from "@/components/CurrentUserProvider";
import EmployeeDailyPerformance from "@/components/performance/EmployeeDailyPerformance";
import HRDailyGoalsManagement from "@/components/performance/HRDailyGoalsManagement";
import EmployeeFeedbackForm from "@/components/performance/EmployeeFeedbackForm";
import HRFeedbackManagement from "@/components/performance/HRFeedbackManagement";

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

  return (
    <div className="p-4 sm:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-slate-900">
          Performance
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Track goals, review performance, and manage employee development.
        </p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">
          Performance Management
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Your Performance workspace is ready. Performance features will be
          displayed here based on your role and permissions.
        </p>
      </div>
    </div>
  );
}
