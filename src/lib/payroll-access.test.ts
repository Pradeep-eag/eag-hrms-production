import { describe, expect, it } from "vitest";
import { getPermissions, type Role } from "@/lib/permissions";
import { canEditSalary, canReadPayroll } from "@/lib/payroll-access";
import type { SessionUser } from "@/lib/session";

const user = (role: Role, employeeId: string | null): SessionUser => ({
  id: "u1",
  name: "Test",
  email: "t@example.com",
  role,
  employeeId,
  permissions: getPermissions(role),
});

describe("payroll access", () => {
  it("lets HR and Super Admin read anyone's pay", () => {
    expect(canReadPayroll(user("HR", "e1"), "e2")).toBe(true);
    expect(canReadPayroll(user("SUPER_ADMIN", null), "e2")).toBe(true);
  });

  it("lets employees and managers read only their own pay", () => {
    expect(canReadPayroll(user("EMPLOYEE", "e1"), "e1")).toBe(true);
    expect(canReadPayroll(user("EMPLOYEE", "e1"), "e2")).toBe(false);
    // A manager never sees their team's salary
    expect(canReadPayroll(user("MANAGER", "m1"), "e2")).toBe(false);
    expect(canReadPayroll(user("MANAGER", "m1"), "m1")).toBe(true);
  });

  it("stops anyone editing their own salary", () => {
    expect(canEditSalary(user("HR", "e1"), "e2")).toBe(true);
    expect(canEditSalary(user("HR", "e1"), "e1")).toBe(false);
    expect(canEditSalary(user("SUPER_ADMIN", null), "e1")).toBe(true);
    expect(canEditSalary(user("EMPLOYEE", "e1"), "e1")).toBe(false);
    expect(canEditSalary(user("MANAGER", "m1"), "e2")).toBe(false);
  });
});
