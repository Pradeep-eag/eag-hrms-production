import { describe, expect, it } from "vitest";
import { holidayRowFromSheet, planHolidays, summarise } from "@/lib/holiday-sheet";
import { hasPermission } from "@/lib/permissions";

describe("who can manage holidays", () => {
  it("HR, Manager and Super Admin can; Team Manager and Employee cannot", () => {
    expect(["SUPER_ADMIN", "HR", "MANAGER"].every((r) => hasPermission(r as "HR", "holiday.manage"))).toBe(true);
    expect(hasPermission("TEAM_MANAGER", "holiday.manage")).toBe(false);
    expect(hasPermission("EMPLOYEE", "holiday.manage")).toBe(false);
  });
});

describe("holidayRowFromSheet", () => {
  it("reads Excel dates, typed dates and loose headings", () => {
    expect(holidayRowFromSheet({ Date: 46048, "Holiday Name": " Republic Day " }, 2)).toEqual({ row: 2, date: "2026-01-26", name: "Republic Day" });
    expect(holidayRowFromSheet({ date: "15-08-2026", Occasion: "Independence Day" }, 3)).toEqual({ row: 3, date: "2026-08-15", name: "Independence Day" });
    expect(holidayRowFromSheet({ Date: "", Name: "" }, 4)).toBeNull();
    expect(holidayRowFromSheet({ Date: "someday", Name: "X" }, 5)).toEqual({ row: 5, date: "someday", name: "X" });
  });
});

describe("planHolidays", () => {
  const existing = new Map([
    ["2026-01-26", "Republic Day"],
    ["2026-11-08", "Deepavali"],
  ]);

  it("adds new dates, renames changed names and leaves the rest", () => {
    const results = planHolidays(
      [
        { row: 2, date: "2026-01-26", name: "Republic Day" },
        { row: 3, date: "2026-11-08", name: "Diwali" },
        { row: 4, date: "2026-10-02", name: "Gandhi Jayanti" },
      ],
      existing
    );
    expect(results.map((r) => r.status)).toEqual(["unchanged", "rename", "add"]);
    expect(results[1].from).toBe("Deepavali");
    expect(summarise(results)).toEqual({ rows: 3, add: 1, rename: 1, unchanged: 1, errors: 0 });
  });

  it("reports bad dates, missing names and repeated dates", () => {
    const results = planHolidays(
      [
        { row: 2, date: "31-02-2026", name: "Nope" },
        { row: 3, date: "2026-05-01", name: "" },
        { row: 4, date: "", name: "No date" },
        { row: 5, date: "2026-05-01", name: "May Day" },
        { row: 6, date: "2026-05-01", name: "Labour Day" },
      ],
      new Map()
    );
    expect(results.map((r) => r.status)).toEqual(["error", "error", "error", "add", "error"]);
    expect(results[2].message).toBe("Date is missing");
    expect(results[4].message).toContain("row 5");
  });
});
