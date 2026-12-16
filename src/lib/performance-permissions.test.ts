import { describe, expect, it } from "vitest";
import { hasPermission } from "@/lib/permissions";

describe("performance permissions", () => {
  it("lets managers see and review their team's goals", () => {
    expect(hasPermission("MANAGER", "performance.goal.read.team")).toBe(true);
    expect(hasPermission("MANAGER", "performance.goal.review")).toBe(true);
    expect(hasPermission("MANAGER", "performance.goal.read.all")).toBe(false);
  });

  it("makes the Team Manager a team lead below Manager", () => {
    // Follows the team
    expect(hasPermission("TEAM_MANAGER", "employee.read.team")).toBe(true);
    expect(hasPermission("TEAM_MANAGER", "attendance.read")).toBe(true);
    expect(hasPermission("TEAM_MANAGER", "leave.read")).toBe(true);
    expect(hasPermission("TEAM_MANAGER", "performance.goal.read.team")).toBe(true);
    expect(hasPermission("TEAM_MANAGER", "performance.goal.review")).toBe(true);
    // Does not approve or write formal reviews
    expect(hasPermission("TEAM_MANAGER", "leave.review")).toBe(false);
    expect(hasPermission("TEAM_MANAGER", "attendance.correction.review")).toBe(false);
    expect(hasPermission("TEAM_MANAGER", "performance.review.write")).toBe(false);
    // No sensitive HR access
    expect(hasPermission("TEAM_MANAGER", "employee.read.all")).toBe(false);
    expect(hasPermission("TEAM_MANAGER", "document.read.all")).toBe(false);
    expect(hasPermission("TEAM_MANAGER", "payroll.manage")).toBe(false);
    expect(hasPermission("TEAM_MANAGER", "user.manage")).toBe(false);
  });

  it("keeps employees to their own goals", () => {
    expect(hasPermission("EMPLOYEE", "performance.goal.submit.self")).toBe(true);
    expect(hasPermission("EMPLOYEE", "performance.goal.read.team")).toBe(false);
    expect(hasPermission("EMPLOYEE", "performance.goal.review")).toBe(false);
  });
});
