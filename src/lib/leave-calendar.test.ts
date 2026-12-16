import { describe, expect, it } from "vitest";
import {
  calendarDays,
  calendarSummary,
  leaveCode,
  leaveOn,
  monthRange,
  weekRange,
  type CalendarLeave,
} from "@/lib/leave-calendar";

const leave = (over: Partial<CalendarLeave>): CalendarLeave => ({
  _id: "l1", employee: "e1", type: "Earned Leave", code: "EL", status: "Approved",
  startDate: "2026-11-19", endDate: "2026-11-24", days: 4, reason: "Trip", countCalendarDays: false, ...over,
});

describe("leave calendar", () => {
  it("makes short codes for the policy leave types", () => {
    expect(leaveCode("Sick Leave")).toBe("SL");
    expect(leaveCode("Earned Leave")).toBe("EL");
    expect(leaveCode("Loss of Pay")).toBe("LOP");
    expect(leaveCode("Maternity Leave (Adoption)")).toBe("MLA");
    expect(leaveCode("Parental Leave (Single Father)")).toBe("PLS");
  });

  it("works out month and Monday-to-Sunday week ranges", () => {
    expect(monthRange("2026-11")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(weekRange("2026-11-19")).toEqual({ from: "2026-11-16", to: "2026-11-22" }); // Thu → Mon..Sun
    expect(weekRange("2026-11-22")).toEqual({ from: "2026-11-16", to: "2026-11-22" }); // Sunday
  });

  it("skips weekends and holidays inside a leave, except calendar-day leave", () => {
    const days = calendarDays("2026-11-19", "2026-11-24", new Map([["2026-11-20", "Test Holiday"]]), "2026-11-23");
    const marked = (l: CalendarLeave) => days.map((d) => (leaveOn([l], d) ? 1 : 0)).join("");
    // Thu 19, Fri 20 (holiday), Sat 21, Sun 22, Mon 23, Tue 24
    expect(marked(leave({}))).toBe("100011");
    expect(marked(leave({ countCalendarDays: true }))).toBe("111111");
    expect(days.find((d) => d.today)?.date).toBe("2026-11-23");
    expect(days[1].holiday).toBe("Test Holiday");
  });

  it("summarises today, the coming week and pending requests", () => {
    const leaves = [
      leave({}), // approved, covers today
      leave({ _id: "l2", employee: "e2", status: "Pending", startDate: "2026-11-26", endDate: "2026-11-26" }),
      leave({ _id: "l3", employee: "e3", startDate: "2026-12-20", endDate: "2026-12-21" }),
    ];
    expect(calendarSummary(leaves, "2026-11-23")).toEqual({ onLeaveToday: 1, upcoming: 1, pending: 1 });
  });
});
