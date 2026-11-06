import { describe, expect, it } from "vitest";
import { checkLeaveDates, datesBetween, leaveDays } from "@/lib/leave";

describe("datesBetween", () => {
  it("includes both ends and crosses month boundaries", () => {
    expect(datesBetween("2026-02-27", "2026-03-02")).toEqual([
      "2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02",
    ]);
    expect(datesBetween("2026-11-06", "2026-11-06")).toEqual(["2026-11-06"]);
  });
});

describe("leaveDays", () => {
  it("skips weekends and holidays", () => {
    // Fri 13 Aug 2027 → Tue 17 Aug 2027, with 16 Aug a holiday
    // (Sat 14 and Sun 15 are weekend)
    expect(leaveDays("2027-08-13", "2027-08-17", new Set(["2027-08-16"]))).toEqual([
      "2027-08-13", "2027-08-17",
    ]);
  });

  it("is empty for a weekend-only request", () => {
    expect(leaveDays("2026-11-07", "2026-11-08", new Set())).toEqual([]);
  });
});

describe("checkLeaveDates", () => {
  it("rejects bad ranges", () => {
    expect(checkLeaveDates("2026-11-10", "2026-11-09")).toMatch(/after/);
    expect(checkLeaveDates("2026-12-30", "2027-01-02")).toMatch(/new year/);
    expect(checkLeaveDates("2026-01-01", "2026-06-01")).toMatch(/60 days/);
    expect(checkLeaveDates("2026-11-09", "2026-11-13")).toBeNull();
  });
});
