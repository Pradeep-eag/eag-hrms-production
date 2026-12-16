"use client";

import { useCan, useCurrentUser } from "@/components/CurrentUserProvider";
import EmployeeDailyPerformance from "@/components/performance/EmployeeDailyPerformance";
import HRDailyGoalsManagement from "@/components/performance/HRDailyGoalsManagement";
import EmployeeFeedbackForm from "@/components/performance/EmployeeFeedbackForm";
import HRFeedbackManagement from "@/components/performance/HRFeedbackManagement";
import TeamGoals from "@/components/performance/TeamGoals";
import MyReviews from "@/components/performance/reviews/MyReviews";
import ReviewsManager from "@/components/performance/reviews/ReviewsManager";

function Header({ description }: { description: string }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">Performance</h1>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </div>
  );
}

// Sections are chosen by permission, not role name, so a new role (such as
// Team Manager) gets the right view without changes here
export default function PerformancePage() {
  const user = useCurrentUser();
  const can = useCan();

  // HR and Super Admin: the whole company
  if (can("performance.goal.read.all")) {
    return (
      <div className="space-y-8 p-4 sm:p-8">
        <Header description="Monitor employee daily goals, review progress, and support employee development." />
        {can("performance.review.write") && <ReviewsManager />}
        <HRDailyGoalsManagement />
        {can("performance.feedback.read.all") && <HRFeedbackManagement />}
        {/* An HR person is reviewed too (by another HR user or the Super Admin) */}
        {user.employeeId && <MyReviews />}
      </div>
    );
  }

  // Manager and Team Manager: their team plus their own goals and reviews
  if (can("performance.goal.read.team")) {
    return (
      <div className="space-y-8 p-4 sm:p-8">
        <Header
          description={
            can("performance.review.write")
              ? "Review your team, follow their goals and give feedback, and track your own goals and reviews."
              : "Follow your team's goals and give feedback, and track your own goals and reviews."
          }
        />
        {can("performance.review.write") && <ReviewsManager />}
        <TeamGoals />
        <MyReviews />
        <EmployeeDailyPerformance />
        {can("performance.feedback.submit.self") && <EmployeeFeedbackForm />}
      </div>
    );
  }

  // Employee: their own goals, reviews and feedback to HR
  return (
    <div className="space-y-8 p-4 sm:p-8">
      <Header description="Track your daily goals, monitor your progress, and share feedback with HR." />
      <MyReviews />
      <EmployeeDailyPerformance />
      {can("performance.feedback.submit.self") && <EmployeeFeedbackForm />}
    </div>
  );
}
