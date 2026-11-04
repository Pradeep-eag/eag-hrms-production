import { describe, expect, it } from "vitest";
import { canSeeSensitive, employeeReadScope } from "@/lib/employee-access";
import { getPermissions, type Role } from "@/lib/permissions";
import type { SessionUser } from "@/lib/session";

const EMP_ID = "64b000000000000000000001";
const OTHER_ID = "64b000000000000000000002";

function userWith(role: Role, employeeId: string | null = EMP_ID): SessionUser {
  return {
    id: "u1",
    name: "Test",
    email: "t@example.com",
    role,
    employeeId,
    permissions: getPermissions(role),
  };
}

describe("employeeReadScope", () => {
  it("lets Super Admin and HR read every employee", () => {
    expect(employeeReadScope(userWith("SUPER_ADMIN", null))).toEqual({});
    expect(employeeReadScope(userWith("HR"))).toEqual({});
  });

  it("limits a manager to their direct reports and themselves", () => {
    expect(employeeReadScope(userWith("MANAGER"))).toEqual({
      $or: [{ reportingManager: EMP_ID }, { _id: EMP_ID }],
    });
  });

  it("limits an employee to their own record", () => {
    expect(employeeReadScope(userWith("EMPLOYEE"))).toEqual({ _id: EMP_ID });
  });

  it("gives no access when a non-HR login has no linked employee", () => {
    expect(employeeReadScope(userWith("MANAGER", null))).toBeNull();
    expect(employeeReadScope(userWith("EMPLOYEE", null))).toBeNull();
  });
});

describe("canSeeSensitive", () => {
  it("allows HR and the employee themselves, not a manager viewing a report", () => {
    expect(canSeeSensitive(userWith("HR"), OTHER_ID)).toBe(true);
    expect(canSeeSensitive(userWith("EMPLOYEE"), EMP_ID)).toBe(true);
    expect(canSeeSensitive(userWith("MANAGER"), OTHER_ID)).toBe(false);
  });
});
