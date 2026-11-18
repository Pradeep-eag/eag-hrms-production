
"use client";

import { useCurrentUser } from "@/components/CurrentUserProvider";
import EmployeeDailyPerformance from "@/components/performance/EmployeeDailyPerformance";
import HRDailyGoalsManagement from "@/components/performance/HRDailyGoalsManagement";
import EmployeeFeedbackForm from "@/components/performance/EmployeeFeedbackForm";
import HRFeedbackManagement from "@/components/performance/HRFeedbackManagement";
import TeamGoals from "@/components/performance/TeamGoals";
import MyReviews from "@/components/performance/reviews/MyReviews";
import ReviewsManager from "@/components/performance/reviews/ReviewsManager";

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

        <MyReviews />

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

      <ReviewsManager />

      <HRDailyGoalsManagement />

      <HRFeedbackManagement />

      {/* An HR person is reviewed too (by another HR user or the Super Admin) */}
      {user.employeeId && <MyReviews />}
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
          Review your team, follow their goals and give feedback, and track
          your own goals and reviews.
        </p>
      </div>

      <ReviewsManager />

      <TeamGoals />

      <MyReviews />

      <EmployeeDailyPerformance />
    </div>
  );
}
