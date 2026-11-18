import { describe, expect, it } from "vitest";
import { hasPermission } from "@/lib/permissions";

describe("performance permissions", () => {
  it("lets managers see and review their team's goals", () => {
    expect(hasPermission("MANAGER", "performance.goal.read.team")).toBe(true);
    expect(hasPermission("MANAGER", "performance.goal.review")).toBe(true);
    expect(hasPermission("MANAGER", "performance.goal.read.all")).toBe(false);
  });

  it("keeps employees to their own goals", () => {
    expect(hasPermission("EMPLOYEE", "performance.goal.submit.self")).toBe(true);
    expect(hasPermission("EMPLOYEE", "performance.goal.read.team")).toBe(false);
    expect(hasPermission("EMPLOYEE", "performance.goal.review")).toBe(false);
  });
});
