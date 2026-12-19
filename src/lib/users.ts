// Rules for login accounts, shared by the API and the UI (no database code here)
import type { Role } from "@/lib/permissions";

export const MIN_PASSWORD_LENGTH = 10;

// HR and Super Admin have equal authority over login accounts.
const ADMIN_ASSIGNABLE_ROLES: readonly Role[] = [
  "SUPER_ADMIN",
  "HR",
  "MANAGER",
  "TEAM_MANAGER",
  "EMPLOYEE",
];

const ASSIGNABLE: Record<Role, readonly Role[]> = {
  SUPER_ADMIN: ["SUPER_ADMIN", "HR", "MANAGER", "TEAM_MANAGER", "EMPLOYEE"],
  HR: ADMIN_ASSIGNABLE_ROLES,
  MANAGER: [],
  TEAM_MANAGER: [],
  EMPLOYEE: [],
};

export function assignableRoles(actor: Role): readonly Role[] {
  return ASSIGNABLE[actor];
}

// Can `actor` manage a login that has (or will get) `role`?
export function canManageRole(actor: Role, role: Role) {
  return ASSIGNABLE[actor].includes(role);
}

// Returns an error message or null
export function checkNewPassword(password: unknown): string | null {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (password.length > 128) return "Password must be 128 characters or fewer";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "Password must contain both letters and numbers";
  }
  return null;
}
