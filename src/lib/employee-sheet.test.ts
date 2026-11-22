import { describe, expect, it } from "vitest";
import { columnKey, rowFromSheet, toIsoDate } from "@/lib/employee-sheet";

describe("toIsoDate", () => {
  it("reads Excel day numbers and typed dates", () => {
    expect(toIsoDate(46037)).toBe("2026-01-15"); // Excel's number for 15 Jan 2026
    expect(toIsoDate("2026-01-15")).toBe("2026-01-15");
    expect(toIsoDate("15-01-2026")).toBe("2026-01-15");
    expect(toIsoDate("15/1/2026")).toBe("2026-01-15");
  });
  it("rejects impossible or unclear dates", () => {
    expect(toIsoDate("31-02-2026")).toBeNull();
    expect(toIsoDate("Jan 15")).toBeNull();
    expect(toIsoDate("")).toBeNull();
  });
});

describe("rowFromSheet", () => {
  it("matches headers loosely and drops empty cells and unknown columns", () => {
    expect(columnKey("official_email")).toBe("email");
    expect(columnKey("Team Manager ID")).toBe("reportingManager");
    expect(columnKey(" Reporting Manager ID ")).toBe("reportingManager"); // files with the old heading still work
    expect(
      rowFromSheet({ "Employee ID": "EMP0001", Phone: 9876543210, Gender: "", Notes: "ignore me", "Date of Joining": "01/07/2026" })
    ).toEqual({ employeeId: "EMP0001", phoneNumber: "9876543210", dateOfJoining: "2026-07-01" });
  });
  it("keeps an invalid date as text so the server can report it", () => {
    expect(rowFromSheet({ "Employee ID": "E1", "Date of Birth": "someday" })).toEqual({ employeeId: "E1", dateOfBirth: "someday" });
  });
});
