// Central list of permissions and which roles have them.
// Every API route checks one of these on the server, so hiding a button in the
// UI is never the only protection.
//
// This map is static for now. Spec section 2.1 says Super Admin should be able
// to manage permissions, so a later step can move it into a Role collection
// without changing how routes call `authorize()`.

export const ROLES = ["SUPER_ADMIN", "HR", "MANAGER", "TEAM_MANAGER", "EMPLOYEE"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  // Employee records. The read permissions decide how many records a user sees.
  "employee.read.all", // every employee (HR, Super Admin)
  "employee.read.team", // only people who report to me (Manager)
  "employee.read.self", // only my own record (everyone with a linked employee)
  "employee.create",
  "employee.update",
  "employee.exit", // move an employee to Notice Period / Exited (never hard delete)
    // Employee details change requests (HR approval required).
  "employee.details.request.submit.self",
  "employee.details.request.submit.team",
  "employee.details.request.read.self",
  "employee.details.request.read.team",
  "employee.details.request.read.all",
  "employee.details.request.review",

  // Organisation structure
  "department.read",
  "department.manage",
  "designation.read",
  "designation.manage",

  // Employee documents (spec section 7)
  "document.read.all", // documents of any employee (HR, Super Admin)
  "document.read.self", // only my own documents
  "document.upload.self", // upload to my own record
  "document.manage", // upload to anyone's record and delete

  // Attendance (spec section 8). Which records a user sees follows the same
  // all / team / self scope as employee records.
  "attendance.mark", // check in/out and request corrections for myself
  "attendance.read", // view attendance within my employee scope
  "attendance.manage", // edit any record directly and export reports
  "attendance.correction.review", // approve/reject requests within my scope

  // Leave (spec sections 9 and 10). Visibility follows the employee scope.
  "leave.apply", // apply for / cancel my own leave
  "leave.read", // view leave within my employee scope
  "leave.review", // approve/reject requests within my scope
  "leave.type.manage", // configure leave types and quotas
  "holiday.manage", // add, edit and delete company holidays

  // Login accounts. Which roles someone may grant is limited in lib/users.ts
  // (only the Super Admin manages HR and Super Admin logins).
  "user.manage",

  // Portal settings, e.g. whether Managers may edit holidays (Super Admin only)
  "settings.manage",

  // Payroll (spec section 11). Salary is sensitive: managers get no access to
  // their team's pay, and nobody edits their own salary (see lib/payroll-access.ts).
  "payroll.manage", // salary structures, monthly payroll runs, all payslips
  "payroll.read.self", // my own salary and published payslips
  "performance.goal.submit.self",
  "performance.goal.read.all",
  "performance.goal.read.team", // goals of my direct reports (Manager)
  "performance.goal.review", // add a remark on a team member's goal (Manager)
  "performance.feedback.submit.self",
  "performance.feedback.read.all",
  // Formal performance reviews (spec 12). Who can be reviewed follows the
  // employee scope: HR everyone, a manager their direct reports; never yourself.
  "performance.review.write", // create, edit and share reviews
  "performance.review.read.self", // see my own shared reviews and respond

  // Bank details (salary account). Sensitive: HR and the employee only, never managers.
  "bank.manage", // view, edit and verify anyone's bank details
  "bank.self", // view and update my own (HR verifies the change)
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  SUPER_ADMIN: PERMISSIONS,

  HR: [
    "employee.read.all",
    "employee.create",
    "employee.update",
    "employee.exit",
    "department.read",
    "department.manage",
    "designation.read",
    "designation.manage",
    "document.read.all",
    "document.manage",
    "attendance.mark",
    "attendance.read",
    "attendance.manage",
    "attendance.correction.review",
    "leave.apply",
    "leave.read",
    "leave.review",
    "leave.type.manage",
    "holiday.manage",
    "user.manage",
    "payroll.manage",
    "payroll.read.self",
    "performance.goal.submit.self",
    "performance.goal.read.all",
    "performance.feedback.read.all",
    "performance.review.write",
    "performance.review.read.self",
    "bank.manage",
    "bank.self",
        "employee.details.request.submit.self",
    "employee.details.request.submit.team",
    "employee.details.request.read.self",
    "employee.details.request.read.team",
    "employee.details.request.read.all",
    "employee.details.request.review",
  ],

  // Managers get no access to their team's documents: they hold sensitive
  // personal data (PAN, Aadhaar), which spec 2.3 keeps away from managers.
  MANAGER: [
    "employee.read.team",
    "employee.read.self",
    "department.read",
    "designation.read",
    "document.read.self",
    "document.upload.self",
    "attendance.mark",
    "attendance.read",
    "attendance.correction.review",
    "leave.apply",
    "leave.read",
    "leave.review",
    "payroll.read.self",
    "performance.goal.submit.self",
    "performance.goal.read.team",
    "performance.goal.review",
    "performance.review.write",
    "performance.review.read.self",
    "bank.self",
    "employee.details.request.submit.self",
    "employee.details.request.submit.team",
    "employee.details.request.read.self",
    "employee.details.request.read.team",
    "holiday.manage", // keeps the holiday calendar up to date (add, edit, upload)
  ],

  // A team lead below Manager: follows their direct reports (records,
  // attendance, leave, daily goals and goal remarks) but does not approve leave
  // or attendance corrections and does not write formal performance reviews.
  // Those stay with the Manager and HR.
  TEAM_MANAGER: [
    "employee.read.team",
    "employee.read.self",
    "department.read",
    "designation.read",
    "document.read.self",
    "document.upload.self",
    "attendance.mark",
    "attendance.read",
    "leave.apply",
    "leave.read",
    "payroll.read.self",
    "performance.goal.submit.self",
    "performance.goal.read.team",
    "performance.goal.review",
    "performance.feedback.submit.self",
    "performance.review.read.self",
    "bank.self",
    "employee.details.request.submit.self",
    "employee.details.request.submit.team",
    "employee.details.request.read.self",
    "employee.details.request.read.team",
    "holiday.manage", // keeps the holiday calendar up to date (add, edit, upload)
  ],

  EMPLOYEE: [
    "employee.read.self",
    "department.read",
    "designation.read",
    "document.read.self",
    "document.upload.self",
    "attendance.mark",
    "attendance.read",
    "leave.apply",
    "leave.read",
    "payroll.read.self",
    "performance.goal.submit.self",
    "performance.feedback.submit.self",
    "performance.review.read.self",
    "bank.self",
        "employee.details.request.submit.self",
    "employee.details.request.read.self",
  ],
};

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  HR: "HR",
  MANAGER: "Manager",
  TEAM_MANAGER: "Team Manager",
  EMPLOYEE: "Employee",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function getPermissions(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return getPermissions(role).includes(permission);
}

export function hasAnyPermission(
  role: Role,
  permissions: readonly Permission[]
): boolean {
  return permissions.some((permission) => hasPermission(role, permission));
}
