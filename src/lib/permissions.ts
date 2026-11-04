// Central list of permissions and which roles have them.
// Every API route checks one of these on the server, so hiding a button in the
// UI is never the only protection.
//
// This map is static for now. Spec section 2.1 says Super Admin should be able
// to manage permissions, so a later step can move it into a Role collection
// without changing how routes call `authorize()`.

export const ROLES = ["SUPER_ADMIN", "HR", "MANAGER", "EMPLOYEE"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  // Employee records. The read permissions decide how many records a user sees.
  "employee.read.all", // every employee (HR, Super Admin)
  "employee.read.team", // only people who report to me (Manager)
  "employee.read.self", // only my own record (everyone with a linked employee)
  "employee.create",
  "employee.update",
  "employee.exit", // move an employee to Notice Period / Exited (never hard delete)

  // Organisation structure
  "department.read",
  "department.manage",
  "designation.read",
  "designation.manage",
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
  ],

  MANAGER: [
    "employee.read.team",
    "employee.read.self",
    "department.read",
    "designation.read",
  ],

  EMPLOYEE: ["employee.read.self", "department.read", "designation.read"],
};

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  HR: "HR",
  MANAGER: "Manager",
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
