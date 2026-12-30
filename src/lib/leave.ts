// Leave helpers shared by the API and the UI (no database code here).
// Dates are "YYYY-MM-DD" strings in IST, like attendance.
import { isDateString } from "@/lib/attendance";

export const LEAVE_STATUSES = ["Pending", "Approved", "Rejected", "Cancelled"] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];

// Statuses that use up balance (Pending reserves days so nobody can over-apply)
export const BALANCE_STATUSES: LeaveStatus[] = ["Pending", "Approved"];

// Two-step approval. While a leave is "Pending" it waits at one of two stages:
//   MANAGER - the employee's reporting manager decides first (nobody else can).
//   HR      - after the manager approves, HR and the Super Admin give final approval.
// A rejection at either stage ends the request: it is never forwarded.
export const APPROVAL_STAGES = ["MANAGER", "HR"] as const;
export type ApprovalStage = (typeof APPROVAL_STAGES)[number];

// Leave saved before two-step approval has no stage: it still waits for the manager.
export function approvalStageOf(leave: { approvalStage?: string | null }): ApprovalStage {
  return leave.approvalStage === "HR" ? "HR" : "MANAGER";
}

// "Awaiting manager" / "Awaiting HR / Admin" for a request that is still open
export function awaitingLabel(status: string, stage: ApprovalStage): string | null {
  if (status !== "Pending") return null;
  return stage === "HR" ? "Awaiting HR / Admin" : "Awaiting manager";
}

export type ReviewAccessInput = {
  stage: ApprovalStage;
  // The employee the leave belongs to, and who they report to right now
  leaveEmployeeId: string;
  reportingManagerId: string | null;
  user: {
    employeeId: string | null;
    canReviewLeave: boolean; // has the leave.review permission
    isFinalReviewer: boolean; // HR / Super Admin: can see every employee
  };
};

// Can this user approve or reject this leave at its current stage?
// The reporting manager is looked up when the request is reviewed, so when HR
// gives an employee a new manager the open requests move to the new manager.
export function leaveReviewAccess(input: ReviewAccessInput): { allowed: true } | { allowed: false; message: string } {
  const { stage, leaveEmployeeId, reportingManagerId, user } = input;

  if (!user.canReviewLeave) return { allowed: false, message: "You do not have permission to do this" };
  if (user.employeeId && user.employeeId === leaveEmployeeId) {
    return { allowed: false, message: "You cannot review your own leave request" };
  }

  if (stage === "MANAGER") {
    if (user.employeeId && reportingManagerId && user.employeeId === reportingManagerId) return { allowed: true };
    return { allowed: false, message: "This request is waiting for the employee's reporting manager to decide first" };
  }

  if (user.isFinalReviewer) return { allowed: true };
  return { allowed: false, message: "This request is waiting for final approval from HR or the Super Admin" };
}

// A rejection must say why, because the employee is told the reason.
export function rejectionReasonError(action: "approve" | "reject", remarks: string): string | null {
  if (action === "reject" && !remarks.trim()) return "Please write the reason for rejecting this leave";
  return null;
}

// Every date from start to end, inclusive
export function datesBetween(start: string, end: string): string[] {
  const dates: string[] = [];
  const day = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (day <= last) {
    dates.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return dates;
}

export function isWeekend(date: string) {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return weekday === 0 || weekday === 6;
}

// Working days a leave covers: weekends and company holidays are not counted.
// shortcut: assumes a Monday–Friday week for everyone; add a per-employee work
// week if some teams work Saturdays.
export function leaveDays(start: string, end: string, holidays: ReadonlySet<string>): string[] {
  return datesBetween(start, end).filter((d) => !isWeekend(d) && !holidays.has(d));
}

// { name, annualQuota, description?, isPaid?, isActive? } — partial for updates
export function validateLeaveType(body: unknown, partial = false) {
  const b = (body ?? {}) as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  if (b.name !== undefined || !partial) {
    const name = typeof b.name === "string" ? b.name.trim() : "";
    if (!name || name.length > 50) return { error: "Name is required (max 50 characters)" };
    data.name = name;
  }
  if (b.annualQuota !== undefined || !partial) {
    const quota = Number(b.annualQuota);
    if (b.annualQuota === "" || !Number.isInteger(quota) || quota < 0 || quota > 365) {
      return { error: "Days per year must be a whole number from 0 to 365" };
    }
    data.annualQuota = quota;
  }
  if (b.description !== undefined) {
    if (typeof b.description !== "string" || b.description.length > 300) {
      return { error: "Description must be 300 characters or fewer" };
    }
    data.description = b.description.trim();
  }
  if (b.isPaid !== undefined) {
    if (typeof b.isPaid !== "boolean") return { error: "Invalid paid flag" };
    data.isPaid = b.isPaid;
  }
  if (b.isActive !== undefined) {
    if (typeof b.isActive !== "boolean") return { error: "Invalid active flag" };
    data.isActive = b.isActive;
  }
  return { data };
}

// { date, name }
export function validateHoliday(body: unknown) {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim() : "";
  if (!isDateString(b.date)) return { error: "Enter a valid date" };
  if (!name || name.length > 100) return { error: "Name is required (max 100 characters)" };
  return { data: { date: b.date, name } };
}

// Returns an error message or null. Long, calendar-day leave such as maternity
// (26 weeks) may run past 60 days and into the next year; it counts against the
// year it starts in.
export function checkLeaveDates(
  start: string,
  end: string,
  options: { maxDays?: number; crossYear?: boolean } = {}
): string | null {
  const maxDays = Math.max(60, options.maxDays ?? 60);
  if (end < start) return "End date must be on or after the start date";
  if (!options.crossYear && start.slice(0, 4) !== end.slice(0, 4)) {
    return "A leave cannot cross into a new year; apply for each year separately";
  }
  if (datesBetween(start, end).length > maxDays) return `A single leave cannot be longer than ${maxDays} days`;
  return null;
}