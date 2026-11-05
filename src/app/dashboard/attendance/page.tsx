"use client";

import { useState } from "react";
import { useCan, useCurrentUser } from "@/components/CurrentUserProvider";
import { Card, PageContainer, PageHeader } from "@/components/ui";
import MyAttendance from "@/components/attendance/MyAttendance";
import TeamAttendance from "@/components/attendance/TeamAttendance";
import CorrectionReview from "@/components/attendance/CorrectionReview";

export default function AttendancePage() {
  const can = useCan();
  const { employeeId } = useCurrentUser();

  // Each tab only appears for users allowed to use it; the API checks again
  const tabs = [
    ...(employeeId && can("attendance.mark") ? ["My Attendance"] : []),
    ...(can("employee.read.all") ? ["All Employees"] : can("employee.read.team") ? ["My Team"] : []),
    ...(can("attendance.correction.review") ? ["Correction Requests"] : []),
  ];
  const [tab, setTab] = useState(tabs[0]);

  return (
    <PageContainer>
      <PageHeader title="Attendance" description="Check in, check out and attendance records." />

      {tabs.length === 0 ? (
        <Card>
          <p className="p-6 text-sm text-slate-500">
            Your login is not linked to an employee record, so there is no attendance to show.
          </p>
        </Card>
      ) : (
        <>
          {tabs.length > 1 && (
            <div role="tablist" className="flex gap-1 mb-6 border-b border-slate-200 overflow-x-auto">
              {tabs.map((name) => (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  aria-selected={tab === name}
                  onClick={() => setTab(name)}
                  className={`whitespace-nowrap px-4 py-3 text-sm font-medium border-b-2 transition ${
                    tab === name ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          )}

          <div role="tabpanel">
            {tab === "My Attendance" && <MyAttendance />}
            {(tab === "All Employees" || tab === "My Team") && <TeamAttendance />}
            {tab === "Correction Requests" && <CorrectionReview />}
          </div>
        </>
      )}
    </PageContainer>
  );
}
