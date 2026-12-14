import { describe, expect, it } from "vitest";
import {
  carriedInto,
  clashingDays,
  countLeaveDays,
  eligibilityError,
  entitlementFor,
  policyWarnings,
  skipsTeamRule,
  validateRules,
} from "@/lib/leave-policy";

const earned = { annualQuota: 15, proRata: true, carryForwardMax: 10 };

describe("entitlementFor (pro-rata)", () => {
  it("gives the full quota to people who joined in earlier years or January", () => {
    expect(entitlementFor(earned, 2026, "2024-08-10")).toBe(15);
    expect(entitlementFor(earned, 2026, "2026-01-20")).toBe(15);
  });
  it("gives joiners a share for the months left, counting the joining month", () => {
    expect(entitlementFor(earned, 2026, "2026-07-01")).toBe(8); // 15 × 6/12 = 7.5 → 8
    expect(entitlementFor(earned, 2026, "2026-12-15")).toBe(1); // 15 × 1/12
    expect(entitlementFor({ annualQuota: 12, proRata: true }, 2026, "2026-04-01")).toBe(9);
  });
  it("gives nothing before joining, and the full quota for non-pro-rata types", () => {
    expect(entitlementFor(earned, 2025, "2026-03-01")).toBe(0);
    expect(entitlementFor({ annualQuota: 2, proRata: false }, 2026, "2026-11-01")).toBe(2);
  });
});

describe("carriedInto (carry forward)", () => {
  it("carries unused days, at most 10, year by year", () => {
    // 2025: 15 earned, 3 used → 12 unused → 10 carried into 2026
    expect(carriedInto(earned, 2026, "2024-01-01", new Map([[2024, 15], [2025, 3]]))).toBe(10);
    // 2024: 15, used 10 → 5 carried; 2025: 15 + 5, used 18 → 2 carried
    expect(carriedInto(earned, 2026, "2024-01-01", new Map([[2024, 10], [2025, 18]]))).toBe(2);
  });
  it("uses the pro-rata share in the joining year", () => {
    // joined July 2025: 8 days, none used → 8 carried
    expect(carriedInto(earned, 2026, "2025-07-01", new Map())).toBe(8);
  });
  it("carries nothing for types without carry forward", () => {
    expect(carriedInto({ annualQuota: 12, proRata: true, carryForwardMax: 0 }, 2026, "2020-01-01", new Map())).toBe(0);
  });
});

describe("countLeaveDays", () => {
  it("counts working days normally and every day for calendar types", () => {
    // Fri 13 Nov 2026 → Mon 16 Nov 2026
    expect(countLeaveDays("2026-11-13", "2026-11-16", new Set(), false)).toBe(2);
    expect(countLeaveDays("2026-11-13", "2026-11-16", new Set(), true)).toBe(4);
  });
});


describe("eligibilityError", () => {
  const maternity = { eligibleGender: "Female" as const, minServiceDays: 80, maxOccasions: 2 };

  it("checks gender, service and lifetime limit", () => {
    expect(eligibilityError("Maternity Leave", maternity, { gender: "Male", joined: "2025-01-01" }, "2026-06-01", 0)).toMatch(/female employees/);
    expect(eligibilityError("Maternity Leave", maternity, { gender: null, joined: "2025-01-01" }, "2026-06-01", 0)).toMatch(/gender/);
    expect(eligibilityError("Maternity Leave", maternity, { gender: "Female", joined: "2026-05-01" }, "2026-06-01", 0)).toMatch(/80 days/);
    expect(eligibilityError("Maternity Leave", maternity, { gender: "Female", joined: "2025-01-01" }, "2026-06-01", 2)).toMatch(/at most 2 times/);
    expect(eligibilityError("Maternity Leave", maternity, { gender: "Female", joined: "2025-01-01" }, "2026-06-01", 1)).toBeNull();
  });

  it("lets a leave with a service minimum start on the day it is reached", () => {
    const rule = { eligibleGender: "" as const, minServiceDays: 90, maxOccasions: 0 };
    expect(eligibilityError("Some Leave", rule, { joined: "2026-01-01" }, "2026-04-01", 0)).toBeNull();
    expect(eligibilityError("Some Leave", rule, { joined: "2026-01-01" }, "2026-03-31", 0)).toMatch(/90 days/);
  });

  it("lets anyone take sick leave from their first day", () => {
    const sick = { eligibleGender: "" as const, minServiceDays: 0, maxOccasions: 0 };
    expect(eligibilityError("Sick Leave", sick, { joined: "2026-11-26" }, "2026-11-26", 0)).toBeNull();
  });

  it("excludes Male employees while allowing Female and Other employees", () => {
    const rule = {
      eligibleGender: "" as const,
      excludedGender: "Male" as const,
      minServiceDays: 0,
      maxOccasions: 0,
    };

    expect(
      eligibilityError("Maternity Leave", rule, { gender: "Male", joined: "2020-01-01" }, "2026-01-01", 0)
    ).toMatch(/not available to male employees/i);

    expect(
      eligibilityError("Maternity Leave", rule, { gender: "Female", joined: "2020-01-01" }, "2026-01-01", 0)
    ).toBeNull();

    expect(
      eligibilityError("Maternity Leave", rule, { gender: "Other", joined: "2020-01-01" }, "2026-01-01", 0)
    ).toBeNull();
  });

  it("does not block an employee with missing gender for an exclusion-only rule", () => {
    const rule = {
      eligibleGender: "" as const,
      excludedGender: "Male" as const,
      minServiceDays: 0,
      maxOccasions: 0,
    };

    expect(
      eligibilityError("Maternity Leave", rule, { gender: null, joined: "2020-01-01" }, "2026-01-01", 0)
    ).toBeNull();
  });
});


describe("policyWarnings", () => {
  it("warns about short notice and missing certificates without blocking", () => {
    expect(policyWarnings({ minNoticeDays: 7, certificateAfterDays: 0 }, "2026-11-25", "2026-11-22", 2)[0]).toMatch(/7 days' notice/);
    expect(policyWarnings({ minNoticeDays: 7, certificateAfterDays: 0 }, "2026-12-10", "2026-11-22", 2)).toEqual([]);
    expect(policyWarnings({ minNoticeDays: 0, certificateAfterDays: 3 }, "2026-12-10", "2026-11-22", 4)[0]).toMatch(/certificate/);
  });
});

describe("clashingDays", () => {
  it("finds working days shared with a teammate's leave", () => {
    // Mine Mon 7 – Fri 11 Dec 2026; teammate Thu 10 – Mon 14 Dec
    expect(clashingDays("2026-12-07", "2026-12-11", [{ startDate: "2026-12-10", endDate: "2026-12-14" }], new Set())).toEqual([
      "2026-12-10",
      "2026-12-11",
    ]);
  });
  it("ignores weekends, holidays and leave on other days", () => {
    // Both only share Sat 12 – Sun 13 Dec
    expect(clashingDays("2026-12-11", "2026-12-14", [{ startDate: "2026-12-12", endDate: "2026-12-13" }], new Set())).toEqual([]);
    expect(clashingDays("2026-12-07", "2026-12-07", [{ startDate: "2026-12-07", endDate: "2026-12-07" }], new Set(["2026-12-07"]))).toEqual([]);
    expect(clashingDays("2026-12-07", "2026-12-08", [{ startDate: "2026-12-09", endDate: "2026-12-10" }], new Set())).toEqual([]);
  });
});

describe("skipsTeamRule", () => {
  it("lets leave nobody can plan skip the one-per-team rule", () => {
    for (const name of ["Sick Leave", "Bereavement Leave", "Maternity Leave", "Maternity Leave (Adoption)"]) {
      expect(skipsTeamRule(name)).toBe(true);
    }
  });
  it("keeps the rule for planned leave", () => {
    for (const name of ["Earned Leave", "Casual Leave", "Loss of Pay"]) expect(skipsTeamRule(name)).toBe(false);
  });
});

describe("validateRules", () => {
  it("accepts valid rules and rejects bad ones", () => {
    expect(validateRules({ eligibleGender: "Female", maxOccasions: 2, countCalendarDays: true }).data).toMatchObject({ maxOccasions: 2 });
    expect(validateRules({ eligibleGender: "Other" }).error).toBeTruthy();
    expect(validateRules({ carryForwardMax: -1 }).error).toBeTruthy();
    expect(validateRules({ proRata: "yes" }).error).toBeTruthy();
  });

  it("accepts Male exclusion and rejects unsupported excluded genders", () => {
    expect(validateRules({ excludedGender: "Male" }).data).toMatchObject({
      excludedGender: "Male",
    });

    expect(validateRules({ excludedGender: "Other" }).error).toBeTruthy();
  });
});