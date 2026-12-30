import { ROLES, hasPermission, type Role } from "@/lib/permissions";
import type { ApprovalStage } from "@/lib/leave";
import type { SessionUser } from "@/lib/session";
import Employee from "@/models/Employee";
import User from "@/models/User";

// Database helpers for the two-step leave approval (see lib/leave.ts for the rules).

// Roles whose login can approve leave, and those that give the final approval (HR, Super Admin)
export const REVIEWER_ROLES = ROLES.filter((r) => hasPermission(r, "leave.review"));
const FINAL_REVIEWER_ROLES = REVIEWER_ROLES.filter((r) => hasPermission(r, "employee.read.all"));

// HR and Super Admin give the final approval; a Manager does the first step only
export function isFinalReviewer(user: Pick<SessionUser, "permissions">) {
  return user.permissions.includes("leave.review") && user.permissions.includes("employee.read.all");
}

// The employee's reporting manager, if they have an active login that can approve leave.
// A Team Manager, a manager without a login, or an exited manager cannot.
export async function approvingManager(employeeId: unknown, reportingManager: unknown) {
  if (!reportingManager || String(reportingManager) === String(employeeId)) return null;

  return User.findOne({ employeeId: String(reportingManager), isActive: true, role: { $in: REVIEWER_ROLES } })
    .select("name email")
    .lean();
}

// A new request starts with the manager. With no manager who can approve, it goes
// straight to HR / Super Admin so that it never waits for someone who cannot act.
export async function initialApprovalStage(employeeId: unknown, reportingManager: unknown): Promise<ApprovalStage> {
  return (await approvingManager(employeeId, reportingManager)) ? "MANAGER" : "HR";
}

// Who gives the final approval: HR and the Super Admin, never the applicant.
// When HR applies, it goes to the Super Admin only, not to HR colleagues.
export async function finalReviewerEmails(applicantEmployeeId: unknown, applicantRole?: Role): Promise<string[]> {
  const roles = applicantRole === "HR" ? FINAL_REVIEWER_ROLES.filter((r) => r !== "HR") : FINAL_REVIEWER_ROLES;
  const users = await User.find({
    isActive: true,
    employeeId: { $ne: String(applicantEmployeeId) },
    role: { $in: roles },
  })
    .select("email")
    .lean();

  return users.map((u) => u.email);
}

// Pending leave that is waiting for this user to decide right now (never their own):
//   - HR / Super Admin: requests at the HR stage;
//   - a reporting manager: their direct reports' requests at the manager stage.
// Returns null when the user reviews nothing.
export async function pendingLeaveFilter(user: SessionUser): Promise<Record<string, unknown> | null> {
  if (!user.permissions.includes("leave.review")) return null;

  const waiting: Record<string, unknown>[] = [];
  if (isFinalReviewer(user)) waiting.push({ approvalStage: "HR" });

  if (user.employeeId) {
    const team = await Employee.find({ reportingManager: user.employeeId }).distinct("_id");
    // A missing stage means leave saved before two-step approval: it waits for the manager
    if (team.length) waiting.push({ approvalStage: { $in: ["MANAGER", null] }, employee: { $in: team } });
  }

  if (waiting.length === 0) return null;

  return {
    status: "Pending",
    $or: waiting,
    ...(user.employeeId ? { employee: { $ne: user.employeeId } } : {}),
  };
}