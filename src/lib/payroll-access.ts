import type { SessionUser } from "@/lib/session";

// Who may see an employee's salary and payslips: payroll staff (HR, Super
// Admin) for everyone, and each employee for themselves. Managers are not
// included, so they never see their team's pay.
export function canReadPayroll(user: SessionUser, employeeId: string) {
  if (user.permissions.includes("payroll.manage")) return true;
  return user.permissions.includes("payroll.read.self") && user.employeeId === employeeId;
}

// Payroll staff may set anyone's salary except their own: an HR person's pay
// is set by another HR user or the Super Admin.
export function canEditSalary(user: SessionUser, employeeId: string) {
  return user.permissions.includes("payroll.manage") && user.employeeId !== employeeId;
}
