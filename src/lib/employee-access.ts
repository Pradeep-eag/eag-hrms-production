import type { Permission } from "@/lib/permissions";
import type { SessionUser } from "@/lib/session";

// Fields a manager should not see for their team members (spec 2.3:
// "Managers should not have access to sensitive HR information").
export const SENSITIVE_EMPLOYEE_FIELDS =
  "-dateOfBirth -address -personalEmail -emergencyContact";

// Returns the MongoDB filter that limits which employees this user may read,
// or null when they may read none.
export function employeeReadScope(user: SessionUser): Record<string, unknown> | null {
  const can = (p: Permission) => user.permissions.includes(p);

  if (can("employee.read.all")) return {};

  if (!user.employeeId) return null;

  const allowed: Record<string, unknown>[] = [];

  if (can("employee.read.team")) allowed.push({ reportingManager: user.employeeId });
  if (can("employee.read.self")) allowed.push({ _id: user.employeeId });

  if (allowed.length === 0) return null;

  return allowed.length === 1 ? allowed[0] : { $or: allowed };
}

// Can this user see the private fields of the given employee?
export function canSeeSensitive(user: SessionUser, employeeId: string) {
  return (
    user.permissions.includes("employee.read.all") || user.employeeId === employeeId
  );
}
