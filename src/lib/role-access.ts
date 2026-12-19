// Access HR and Super Admin can switch on or off per role, on top of the fixed
// role permissions in lib/permissions.ts. No database code here.
import type { Permission, Role } from "@/lib/permissions";

// Holiday calendar: HR and Super Admin always keep access; for these roles the
// HR and Super Admin decide (add, edit, delete and upload holidays).
export const HOLIDAY_ACCESS_ROLES = ["MANAGER", "TEAM_MANAGER"] as const;
export type HolidayAccessRole = (typeof HOLIDAY_ACCESS_ROLES)[number];
export type HolidayAccess = Record<HolidayAccessRole, boolean>;

export const HOLIDAY_ACCESS_KEY = "holidayAccess";
export const DEFAULT_HOLIDAY_ACCESS: HolidayAccess = { MANAGER: true, TEAM_MANAGER: true };

const isAccessRole = (role: Role): role is HolidayAccessRole =>
  (HOLIDAY_ACCESS_ROLES as readonly string[]).includes(role);

// A stored or submitted value â†’ a complete HolidayAccess (missing roles keep the default)
export function readHolidayAccess(value: unknown): HolidayAccess {
  const v = (value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(
    HOLIDAY_ACCESS_ROLES.map((r) => [r, typeof v[r] === "boolean" ? v[r] : DEFAULT_HOLIDAY_ACCESS[r]])
  ) as HolidayAccess;
}

// Request body check: every role must be given as true or false
export function validateHolidayAccess(body: unknown): { data?: HolidayAccess; error?: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  for (const r of HOLIDAY_ACCESS_ROLES) {
    if (typeof b[r] !== "boolean") return { error: `${r} must be true or false` };
  }
  return { data: readHolidayAccess(b) };
}

// The role's permissions with holiday access removed when it is switched off
export function applyHolidayAccess(role: Role, permissions: readonly Permission[], access: HolidayAccess): readonly Permission[] {
  if (!isAccessRole(role) || access[role]) return permissions;
  return permissions.filter((p) => p !== "holiday.manage");
}

// Whether this role's holiday access depends on the setting at all
export const holidayAccessApplies = isAccessRole;
