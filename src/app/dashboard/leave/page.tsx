"use client";

import { useState } from "react";
import { useCan, useCurrentUser } from "@/components/CurrentUserProvider";
import { Card, PageContainer, PageHeader } from "@/components/ui";
import MyLeave from "@/components/leave/MyLeave";
import LeaveRequests from "@/components/leave/LeaveRequests";
import TeamLeaveCalendar from "@/components/leave/TeamLeaveCalendar";

export default function LeavePage() {
  const can = useCan();
  const { employeeId } = useCurrentUser();

  // Each tab only appears for users allowed to use it; the API checks again.
  const tabs = [
    ...(employeeId && can("leave.apply") ? ["My Leave"] : []),
    ...(can("leave.review") ? ["Leave Requests"] : []),

    // Team Manager: sees the team's leave but does not approve it.
    ...(!can("leave.review") && can("employee.read.team")
      ? ["Team Leave"]
      : []),

    // Who is off when, for HR, Managers and Team Managers.
    ...(can("leave.read") &&
    (can("employee.read.all") || can("employee.read.team"))
      ? ["Team Calendar"]
      : []),
  ];

  const [tab, setTab] = useState(tabs[0]);

  // "View on team calendar" from a request opens the calendar at that leave.
  const [focus, setFocus] = useState<{
    date: string;
    leaveId: string;
  } | null>(null);

  const showCalendar = tabs.includes("Team Calendar")
    ? (date: string, leaveId: string) => {
        setFocus({ date, leaveId });
        setTab("Team Calendar");
      }
    : undefined;

  return (
    <PageContainer>
      <PageHeader
        title="Leave"
        description="Apply for leave, check your balance, review requests and see who is off when."
      />

      {tabs.length === 0 ? (
        <Card>
          <p className="p-6 text-sm text-slate-500">
            Your login is not linked to an employee record, so there is no
            leave to show.
          </p>
        </Card>
      ) : (
        <>
          {tabs.length > 1 && (
            <div
              role="tablist"
              className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200"
            >
              {tabs.map((name) => (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  aria-selected={tab === name}
                  onClick={() => setTab(name)}
                  className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition ${
                    tab === name
                      ? "border-blue-800 text-blue-800"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          )}

          <div role="tabpanel">
            {tab === "My Leave" && <MyLeave />}

            {tab === "Leave Requests" && (
              <LeaveRequests onShowCalendar={showCalendar} />
            )}

            {tab === "Team Leave" && (
              <LeaveRequests
                title="Team Leave"
                initialStatus=""
                onShowCalendar={showCalendar}
              />
            )}

            {tab === "Team Calendar" && (
              <TeamLeaveCalendar
                key={focus?.leaveId ?? ""}
                focus={focus}
              />
            )}
          </div>
        </>
      )}
    </PageContainer>
  );
}