import { after } from "next/server";
import { leaveDecisionEmail, leaveRequestEmail } from "@/lib/leave-email";
import { approvingManager, finalReviewerEmails } from "@/lib/leave-flow";
import type { ApprovalStage } from "@/lib/leave";
import { appUrl, sendMail } from "@/lib/mailer";
import type { Role } from "@/lib/permissions";
import Employee from "@/models/Employee";
import Leave from "@/models/Leave";
import User from "@/models/User";

// Leave emails. Each email goes out only after the response has been sent
// (callers wrap these in after()), and a mail problem never breaks the action.

type PopulatedType = { name?: string } | null;

const nameOf = (e: { firstName: string; lastName: string }) => `${e.firstName} ${e.lastName}`;

// A new request: to the reporting manager first. With no manager who can approve,
// straight to HR and the Super Admin.
export async function notifyLeaveApplied(leave: {
  employee: unknown;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  leaveTypeName: string;
  applicantRole: Role;
  stage: ApprovalStage;
}) {
  const employee = await Employee.findById(leave.employee)
    .select("employeeId firstName lastName reportingManager")
    .lean();
  if (!employee) return;

  let to: string[] = [];
  if (leave.stage === "MANAGER") {
    const manager = await approvingManager(employee._id, employee.reportingManager);
    if (manager) to = [manager.email];
  }
  if (to.length === 0) to = await finalReviewerEmails(employee._id, leave.applicantRole);

  const mail = leaveRequestEmail({
    employeeName: nameOf(employee),
    employeeCode: employee.employeeId,
    leaveType: leave.leaveTypeName,
    startDate: leave.startDate,
    endDate: leave.endDate,
    days: leave.days,
    reason: leave.reason,
    reviewUrl: appUrl("/dashboard/leave"),
  });
  await sendMail({ to, ...mail });
}

// The manager approved: the second step goes to HR and the Super Admin.
export async function notifyLeaveManagerApproved(leaveId: unknown, managerName: string) {
  const leave = await Leave.findById(leaveId)
    .populate("leaveType", "name")
    .populate("employee", "employeeId firstName lastName")
    .lean();
  if (!leave) return;

  const employee = leave.employee as unknown as { _id: unknown; employeeId: string; firstName: string; lastName: string };
  const applicant = await User.findOne({ employeeId: String(employee._id) }).select("role").lean();
  const to = await finalReviewerEmails(employee._id, applicant?.role);

  const mail = leaveRequestEmail({
    employeeName: nameOf(employee),
    employeeCode: employee.employeeId,
    leaveType: (leave.leaveType as unknown as PopulatedType)?.name ?? "Leave",
    startDate: leave.startDate,
    endDate: leave.endDate,
    days: leave.days,
    reason: leave.reason,
    reviewUrl: appUrl("/dashboard/leave"),
    stage: "HR",
    managerName,
    managerRemarks: leave.managerRemarks,
  });
  await sendMail({ to, ...mail });
}

// The final result (approved, or rejected with the reason) goes to the employee.
// A rejection by the manager ends here: nothing is sent to HR or the Super Admin.
export async function notifyLeaveDecision(
  leaveId: unknown,
  decision: { result: "Approved" | "Rejected"; decidedBy: string; decidedByRole: "manager" | "HR / Admin" }
) {
  const leave = await Leave.findById(leaveId)
    .populate("leaveType", "name")
    .populate("employee", "employeeId firstName lastName email")
    .lean();
  if (!leave) return;

  const employee = leave.employee as unknown as {
    employeeId: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  if (!employee?.email) return;

  const mail = leaveDecisionEmail({
    employeeName: nameOf(employee),
    employeeCode: employee.employeeId,
    leaveType: (leave.leaveType as unknown as PopulatedType)?.name ?? "Leave",
    startDate: leave.startDate,
    endDate: leave.endDate,
    days: leave.days,
    reason: leave.reason,
    decision: decision.result,
    decidedBy: decision.decidedBy,
    decidedByRole: decision.decidedByRole,
    remarks: leave.remarks,
    leaveUrl: appUrl("/dashboard/leave"),
  });
  await sendMail({ to: [employee.email], ...mail });
}

// Runs an email job after the response, logging (never throwing) any problem
export function sendAfterResponse(label: string, job: () => Promise<unknown>) {
  after(() => job().catch((error) => console.error(`${label} error:`, error)));
}