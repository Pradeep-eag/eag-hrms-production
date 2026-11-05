import { describe, expect, it } from "vitest";
import {
  checkTimes,
  formatDuration,
  isDateString,
  istDate,
  istDateTime,
  istTime,
  monthRange,
} from "@/lib/attendance";

describe("IST dates", () => {
  it("uses the Indian calendar day, not UTC", () => {
    // 20:00 UTC on 4 Nov is 01:30 on 5 Nov in India
    expect(istDate(new Date("2026-11-04T20:00:00Z"))).toBe("2026-11-05");
    expect(istDate(new Date("2026-11-04T18:00:00Z"))).toBe("2026-11-04");
  });

  it("round-trips a typed time", () => {
    const d = istDateTime("2026-11-05", "09:35");
    expect(d.toISOString()).toBe("2026-11-05T04:05:00.000Z");
    expect(istTime(d)).toBe("09:35");
  });

  it("validates dates", () => {
    expect(isDateString("2026-02-28")).toBe(true);
    expect(isDateString("2026-02-30")).toBe(false);
    expect(isDateString("05-11-2026")).toBe(false);
  });
});

describe("formatDuration", () => {
  it("formats the spec's example", () => {
    expect(formatDuration("2026-11-05T04:05:00Z", "2026-11-05T12:50:00Z")).toBe("8h 45m");
  });

  it("shows a dash for an open or invalid day", () => {
    expect(formatDuration("2026-11-05T04:05:00Z", null)).toBe("—");
    expect(formatDuration("2026-11-05T12:00:00Z", "2026-11-05T04:00:00Z")).toBe("—");
  });
});

describe("monthRange", () => {
  it("handles month lengths and leap years", () => {
    expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(monthRange("2026-11")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(monthRange("2026-13")).toBeNull();
  });
});

describe("checkTimes", () => {
  it("accepts a normal day", () => {
    expect(checkTimes("2026-01-05", "09:30", "18:00")).toBeNull();
    expect(checkTimes("2026-01-05", "09:30")).toBeNull();
  });

  it("rejects bad input", () => {
    expect(checkTimes("2026-01-05", "18:00", "09:30")).toMatch(/after/);
    expect(checkTimes("2026-01-05", undefined, "18:00")).toMatch(/needs a check-in/);
    expect(checkTimes("2026-01-05", "9:30")).toMatch(/HH:MM/);
    expect(checkTimes("2999-01-01", "09:30")).toMatch(/future/);
  });
});
