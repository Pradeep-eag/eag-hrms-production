import { describe, expect, it } from "vitest";
import { readyToShare, validateEmployeeFeedback, validateReview } from "@/lib/performance-review";

const valid = {
  title: "Q4 2026 Review",
  periodStart: "2026-10-01",
  periodEnd: "2026-12-31",
  goals: "Ship the payroll module",
  kpis: [
    { name: "Bugs fixed", target: "20", result: "24", rating: 4 },
    { name: "", target: "", result: "", rating: "" }, // empty row is ignored
  ],
  managerFeedback: "Strong quarter.",
  overallComments: "",
  rating: "4",
};

describe("validateReview", () => {
  it("accepts a valid review and drops empty KPI rows", () => {
    const { data, error } = validateReview(valid);
    expect(error).toBeUndefined();
    expect(data?.kpis).toHaveLength(1);
    expect(data?.rating).toBe(4);
  });

  it("allows an incomplete draft (no rating yet)", () => {
    expect(validateReview({ ...valid, rating: null, managerFeedback: "" }).error).toBeUndefined();
  });

  it("rejects bad input", () => {
    expect(validateReview({ ...valid, title: " " }).error).toMatch(/Title/);
    expect(validateReview({ ...valid, periodEnd: "2026-09-30" }).error).toMatch(/end on or after/);
    expect(validateReview({ ...valid, rating: 6 }).error).toMatch(/1 to 5/);
    expect(validateReview({ ...valid, rating: 3.5 }).error).toMatch(/1 to 5/);
    expect(validateReview({ ...valid, kpis: [{ name: "", target: "10" }] }).error).toMatch(/KPI needs a name/);
    expect(validateReview({ ...valid, kpis: Array(11).fill({ name: "x" }) }).error).toMatch(/At most 10/);
  });
});

describe("readyToShare", () => {
  it("needs a rating and manager feedback", () => {
    expect(readyToShare({ rating: null, managerFeedback: "ok" })).toMatch(/rating/);
    expect(readyToShare({ rating: 3, managerFeedback: "" })).toMatch(/feedback/);
    expect(readyToShare({ rating: 3, managerFeedback: "ok" })).toBeNull();
  });
});

describe("validateEmployeeFeedback", () => {
  it("requires text", () => {
    expect(validateEmployeeFeedback({ employeeFeedback: "  " }).error).toBeTruthy();
    expect(validateEmployeeFeedback({ employeeFeedback: "Thanks" }).data).toBe("Thanks");
  });
});
