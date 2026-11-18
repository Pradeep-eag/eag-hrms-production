import { describe, expect, it } from "vitest";
import { assignableRoles, canManageRole, checkNewPassword } from "@/lib/users";

describe("role rules", () => {
  it("lets only the Super Admin manage HR and Super Admin logins", () => {
    expect(canManageRole("SUPER_ADMIN", "HR")).toBe(true);
    expect(canManageRole("SUPER_ADMIN", "SUPER_ADMIN")).toBe(true);
    expect(canManageRole("HR", "HR")).toBe(false);
    expect(canManageRole("HR", "SUPER_ADMIN")).toBe(false);
  });

  it("lets HR manage employee, team manager and manager logins", () => {
    expect(assignableRoles("HR")).toEqual(["MANAGER", "TEAM_MANAGER", "EMPLOYEE"]);
    expect(canManageRole("SUPER_ADMIN", "TEAM_MANAGER")).toBe(true);
  });

  it("gives managers, team managers and employees no account management", () => {
    expect(assignableRoles("MANAGER")).toEqual([]);
    expect(assignableRoles("TEAM_MANAGER")).toEqual([]);
    expect(canManageRole("EMPLOYEE", "EMPLOYEE")).toBe(false);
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
