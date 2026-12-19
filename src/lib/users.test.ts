import { describe, expect, it } from "vitest";
import { assignableRoles, canManageRole, checkNewPassword } from "@/lib/users";

describe("role rules", () => {
  const allRoles = [
    "SUPER_ADMIN",
    "HR",
    "MANAGER",
    "TEAM_MANAGER",
    "EMPLOYEE",
  ] as const;

  it("gives HR and Super Admin identical account-management authority", () => {
    expect(assignableRoles("SUPER_ADMIN")).toEqual(allRoles);
    expect(assignableRoles("HR")).toEqual(allRoles);

    for (const role of allRoles) {
      expect(canManageRole("SUPER_ADMIN", role)).toBe(true);
      expect(canManageRole("HR", role)).toBe(true);
    }
  });

  it("gives managers, team managers and employees no account management", () => {
    expect(assignableRoles("MANAGER")).toEqual([]);
    expect(assignableRoles("TEAM_MANAGER")).toEqual([]);
    expect(assignableRoles("EMPLOYEE")).toEqual([]);
  });
});

describe("checkNewPassword", () => {
  it("accepts a reasonable password", () => {
    expect(checkNewPassword("Winter2026goal")).toBeNull();
  });

  it("rejects weak or invalid ones", () => {
    expect(checkNewPassword("short1")).toMatch(/at least 10/);
    expect(checkNewPassword("onlyletterslong")).toMatch(/letters and numbers/);
    expect(checkNewPassword("1234567890123")).toMatch(/letters and numbers/);
    expect(checkNewPassword(undefined)).toMatch(/at least/);
    expect(checkNewPassword("a1".repeat(70))).toMatch(/128/);
  });
});
