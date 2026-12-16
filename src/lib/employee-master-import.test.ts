
import { describe, expect, it } from "vitest";
import {
  EMPLOYEE_WORKBOOK_HEADERS,
} from "@/lib/employee-workbook";
import {
  parseEmployeeMasterSheet,
  parseEmployeeReferenceCell,
} from "@/lib/employee-master-import";

describe("employee master workbook import", () => {
  it("validates the original 167 headings and skips template reference rows", () => {
    const rows: unknown[][] = [
      [...EMPLOYEE_WORKBOOK_HEADERS],
      [
        ...Array(167).fill(""),
      ],
      [
        ...Array.from({ length: 167 }, (_, index) =>
          index === 8 ? "Active" :
          index === 9 ? "Permanent" :
          index === 85 ? "Collatted address from all the further Present address" :
          index === 92 ? "Collatted address from all the further permanent address" :
          ""
        ),
      ],
      [
        ...Array.from({ length: 167 }, (_, index) =>
          index === 8 ? "Inactive" :
          index === 9 ? "Contract" :
          ""
        ),
      ],
      [
        ...Array.from({ length: 167 }, (_, index) =>
          index === 8 ? "Resigned" :
          index === 9 ? "Sub-Contract" :
          ""
        ),
      ],
      [
        ...Array.from({ length: 167 }, (_, index) =>
          index === 8 ? "Sabbatical leave" :
          index === 9 ? "Intern" :
          ""
        ),
      ],
      [
        ...Array.from({ length: 167 }, (_, index) =>
          index === 8 ? "Offered" : ""
        ),
      ],
      [
        ...Array.from({ length: 167 }, (_, index) =>
          index === 0 ? "EAG001" :
          index === 2 ? "Rahul" :
          index === 3 ? "Sharma" :
          ""
        ),
      ],
    ];

    const result = parseEmployeeMasterSheet(rows);

    expect(result).toHaveLength(1);
    expect(result[0].rowNumber).toBe(8);
    expect(result[0].employeeId).toBe("EAG001");
  });

  it("does not silently skip an ordinary data row without an Employee ID", () => {
    const rows: unknown[][] = [
      [...EMPLOYEE_WORKBOOK_HEADERS],
      Array.from({ length: 167 }, (_, index) =>
        index === 2 ? "Rahul" : ""
      ),
    ];

    const result = parseEmployeeMasterSheet(rows);

    expect(result).toHaveLength(1);
    expect(result[0].employeeId).toBe("");
  });

  it("rejects incorrect workbook headings", () => {
  const headers: string[] = [...EMPLOYEE_WORKBOOK_HEADERS];
  headers[0] = "Wrong Employee ID";

  expect(() =>
    parseEmployeeMasterSheet([headers])
  ).toThrow(/Invalid workbook heading/);
});
});

describe("employee reference cell parser", () => {
  it("parses Employee ID and employee name", () => {
    expect(
      parseEmployeeReferenceCell("EAG001 - Rahul Sharma")
    ).toEqual({
      employeeId: "EAG001",
      employeeName: "Rahul Sharma",
    });
  });

  it("supports Employee IDs containing hyphens", () => {
    expect(
      parseEmployeeReferenceCell("EAG-001 - Rahul Sharma")
    ).toEqual({
      employeeId: "EAG-001",
      employeeName: "Rahul Sharma",
    });
  });

  it("returns null for a blank cell", () => {
    expect(parseEmployeeReferenceCell("")).toBeNull();
  });

  it("rejects a cell without both values", () => {
    expect(() =>
      parseEmployeeReferenceCell("EAG001")
    ).toThrow(/Employee ID - Employee Name/);
  });
});
