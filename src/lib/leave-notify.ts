import { leaveRequestEmail } from "@/lib/leave-email";
import { appUrl, sendMail } from "@/lib/mailer";
import { ROLES, hasPermission, type Role } from "@/lib/permissions";
import Employee from "@/models/Employee";
import User from "@/models/User";

// Roles that can approve leave, and those that approve for everyone (HR)
const REVIEWER_ROLES = ROLES.filter((r) => hasPermission(r, "leave.review"));
const COMPANY_REVIEWER_ROLES = REVIEWER_ROLES.filter((r) => hasPermission(r, "employee.read.all"));

// Who should hear about a new leave request:
//   1. the employee's reporting manager, if their login can approve leave;
//   2. otherwise HR (no manager, or the manager is a Team Manager who cannot approve);
//   3. if there is no HR login yet, the Super Admin.
// When HR applies, it goes to their manager and never to HR colleagues:
// without a manager who can approve, it goes to the Super Admin.
// Never the applicant themselves.
export async function leaveRecipients(employeeId: string, reportingManager?: unknown, applicantRole?: Role) {
  const notMe = { employeeId: { $ne: employeeId }, isActive: true };

  if (reportingManager) {
    const manager = await User.findOne({ ...notMe, employeeId: reportingManager, role: { $in: REVIEWER_ROLES } })
      .select("email")
      .lean();
    if (manager) return { to: [manager.email], who: "manager" as const };
  }

  if (applicantRole !== "HR") {
    const hr = await User.find({ ...notMe, role: "HR" }).select("email").lean();
    if (hr.length) return { to: hr.map((u) => u.email), who: "hr" as const };
  }

  // The Super Admin; for HR applicants, never their HR colleagues
  const admins = await User.find({
    ...notMe,
    role: { $in: COMPANY_REVIEWER_ROLES.filter((r) => applicantRole !== "HR" || r !== "HR") },
  })
    .select("email")
    .lean();
  return { to: admins.map((u) => u.email), who: "admin" as const };
}

export async function notifyLeaveApplied(leave: {
  employee: unknown;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  leaveTypeName: string;
  applicantRole: Role;
}) {
  const employee = await Employee.findById(leave.employee)
    .select("employeeId firstName lastName reportingManager")
    .lean();
  if (!employee) return;

  const { to } = await leaveRecipients(String(employee._id), employee.reportingManager, leave.applicantRole);
  const mail = leaveRequestEmail({
    employeeName: `${employee.firstName} ${employee.lastName}`,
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
