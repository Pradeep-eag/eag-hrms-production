
import { describe, expect, it } from "vitest";

import {
  columnKey,
  inspectSheetHeaders,
  resolveColumnHeader,
  rowFromSheet,
  toIsoDate,
} from "@/lib/employee-sheet";

describe("toIsoDate", () => {
  it("reads Excel day numbers and typed dates", () => {
    expect(toIsoDate(46037)).toBe("2026-01-15");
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
  it("matches headings loosely and drops empty and unknown cells", () => {
    expect(columnKey("official_email")).toBe("email");
    expect(columnKey("Team Manager ID")).toBe("reportingManager");
    expect(columnKey(" Reporting Manager ID ")).toBe("reportingManager");

    expect(
      rowFromSheet({
        "Employee ID": "EMP0001",
        Phone: 9876543210,
        Gender: "",
        Notes: "ignore me",
        "Date of Joining": "01/07/2026",
      })
    ).toEqual({
      employeeId: "EMP0001",
      phoneNumber: "9876543210",
      dateOfJoining: "2026-07-01",
    });
  });

  it("keeps invalid dates as text for server-side validation", () => {
    expect(
      rowFromSheet({
        "Employee ID": "E1",
        "Date of Birth": "someday",
      })
    ).toEqual({
      employeeId: "E1",
      dateOfBirth: "someday",
    });
  });

  it("recognises common employee heading variations", () => {
    expect(
      rowFromSheet({
        "Employee Number": "EMP0002",
        "EAG Email ID": "employee@eagsoft.com",
        "Employee Mobile No": "9876543210",
        DOB: "15-01-1995",
        "Current Designation": "Software Engineer",
        "Reporting Manager Employee ID": "EMP0001",
        "Bank A/C Number": "1234567890",
      })
    ).toEqual({
      employeeId: "EMP0002",
      email: "employee@eagsoft.com",
      phoneNumber: "9876543210",
      dateOfBirth: "1995-01-15",
      designation: "Software Engineer",
      reportingManager: "EMP0001",
      bankAccount: "1234567890",
    });
  });

  it("recognises employee and bank aliases", () => {
    expect(
      rowFromSheet({
        "Associate ID": "EMP0003",
        "Official Email Address": "person@eagsoft.com",
        "Bank Account Holder Name": "A Person",
        "IFSC Code": "ABCD0123456",
      })
    ).toEqual({
      employeeId: "EMP0003",
      email: "person@eagsoft.com",
      bankHolder: "A Person",
      bankIfsc: "ABCD0123456",
    });
  });

  it("recognises personal contact and department aliases", () => {
    expect(
      rowFromSheet({
        "Employee No.": "EMP0004",
        "Personal Email Address": "personal@example.com",
        "Department Name": "Engineering",
        "Phone Number": "9876543210",
      })
    ).toEqual({
      employeeId: "EMP0004",
      personalEmail: "personal@example.com",
      department: "Engineering",
      phoneNumber: "9876543210",
    });
  });

  it("recognises emergency contact aliases", () => {
    expect(
      rowFromSheet({
        "Emergency Contact Person": "A Person",
        "Emergency Contact Relation": "Parent",
        "Emergency Contact Number": "9876500000",
        "Alternate Emergency Number": "9876500001",
      })
    ).toEqual({
      emergencyName: "A Person",
      emergencyRelationship: "Parent",
      emergencyPhone: "9876500000",
      emergencyAltPhone: "9876500001",
    });
  });

  it("recognises alternative bank account aliases", () => {
    expect(
      rowFromSheet({
        "Account Holder Name": "A Person",
        "Name of Bank": "Example Bank",
        "Account No.": "123456789012",
        "Branch Name": "Central",
        "Account Type": "Savings",
      })
    ).toEqual({
      bankHolder: "A Person",
      bankName: "Example Bank",
      bankAccount: "123456789012",
      bankBranch: "Central",
      bankAccountType: "Savings",
    });
  });

  it("does not map unrelated headings", () => {
    expect(columnKey("Favourite Colour")).toBeUndefined();
    expect(rowFromSheet({ "Favourite Colour": "Blue" })).toEqual({});
  });

  it("handles punctuation, spacing and case differences", () => {
    expect(columnKey("  OFFICIAL---EMAIL  ")).toBe("email");
    expect(columnKey("employee_code")).toBe("employeeId");
  });

  it("does not use an unsafe rounded Excel number", () => {
    expect(
      rowFromSheet({
        "Bank Account Number": 12345678901234567,
      })
    ).toEqual({
      bankAccount: "rounded by Excel",
    });
  });
});

describe("three-level header matching", () => {
  it("classifies canonical headings and registered aliases as exact", () => {
    expect(resolveColumnHeader("Employee ID")).toEqual({
      status: "exact",
      key: "employeeId",
    });

    expect(resolveColumnHeader("Employee Code")).toEqual({
      status: "exact",
      key: "employeeId",
    });

    expect(resolveColumnHeader("Employee Joining Date")).toEqual({
      status: "exact",
      key: "dateOfJoining",
    });
  });

  it("recognises equivalent wording intelligently", () => {
    expect(resolveColumnHeader("Employee's Birth Date")).toEqual({
      status: "intelligent",
      key: "dateOfBirth",
    });

    expect(resolveColumnHeader("Current Mobile Contact")).toEqual({
      status: "intelligent",
      key: "phoneNumber",
    });

    expect(resolveColumnHeader("Permanent Residential PIN")).toEqual({
      status: "intelligent",
      key: "permanentPinCode",
    });

    expect(resolveColumnHeader("Present Residential City")).toEqual({
      status: "intelligent",
      key: "presentCity",
    });
  });

  it("flags a residential city without present/permanent context", () => {
    const result = resolveColumnHeader("Employee Residential City");

    expect(result.status).toBe("ambiguous");

    if (result.status === "ambiguous") {
      expect(result.candidates).toEqual([
        "presentCity",
        "permanentCity",
      ]);
    }
  });

  it("flags manager names because the field requires an employee ID", () => {
    const result = resolveColumnHeader("Name of Immediate Supervisor");

    expect(result.status).toBe("ambiguous");

    if (result.status === "ambiguous") {
      expect(result.candidates).toContain("reportingManager");
    }
  });

  it("reports unknown headings as unmatched", () => {
    expect(resolveColumnHeader("Favourite Colour")).toEqual({
      status: "unmatched",
    });
  });

  it("inspects all headings without silently resolving ambiguous ones", () => {
    const result = inspectSheetHeaders([
      "Employee ID",
      "Employee's Birth Date",
      "Employee Residential City",
      "Favourite Colour",
    ]);

    expect(result.map((item) => item.resolution.status)).toEqual([
      "exact",
      "intelligent",
      "ambiguous",
      "unmatched",
    ]);
  });
});
