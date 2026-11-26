
import { describe, expect, it } from "vitest";

import {
  EMPLOYEE_WORKBOOK_COLUMNS,
  EMPLOYEE_WORKBOOK_HEADERS,
  EMPLOYEE_WORKBOOK_COLUMN_COUNT,
  employeeWorkbookRowFromArray,
  employeeWorkbookRowsFromArray,
  validateEmployeeWorkbookHeaders,
} from "@/lib/employee-workbook";

describe("employee workbook mapping", () => {
  it("contains exactly 167 columns with unique internal keys", () => {
    expect(EMPLOYEE_WORKBOOK_COLUMN_COUNT).toBe(167);
    expect(EMPLOYEE_WORKBOOK_COLUMNS).toHaveLength(167);

    expect(
      new Set(EMPLOYEE_WORKBOOK_COLUMNS.map((column) => column.key)).size
    ).toBe(167);
  });

  it("preserves duplicate Excel headings", () => {
    expect(
      EMPLOYEE_WORKBOOK_HEADERS.length -
        new Set(EMPLOYEE_WORKBOOK_HEADERS).size
    ).toBe(9);
  });
});

describe("validateEmployeeWorkbookHeaders", () => {
  it("accepts the exact official headers", () => {
    expect(() =>
      validateEmployeeWorkbookHeaders([...EMPLOYEE_WORKBOOK_HEADERS])
    ).not.toThrow();
  });

  it("accepts CRLF newline differences", () => {
    const headers: string[] = [...EMPLOYEE_WORKBOOK_HEADERS];

    headers[0] = "Employee\r\nID";

    expect(() =>
      validateEmployeeWorkbookHeaders(headers)
    ).not.toThrow();
  });

  it("rejects an incorrect column count", () => {
    expect(() =>
      validateEmployeeWorkbookHeaders(EMPLOYEE_WORKBOOK_HEADERS.slice(0, 166))
    ).toThrow(/Expected exactly 167 columns/);
  });

  it("rejects reordered columns", () => {
    const headers = [...EMPLOYEE_WORKBOOK_HEADERS];

    [headers[0], headers[1]] = [headers[1], headers[0]];

    expect(() =>
      validateEmployeeWorkbookHeaders(headers)
    ).toThrow(/Invalid workbook heading at column 1/);
  });

  it("rejects changed headings", () => {
    const headers: string[] = [...EMPLOYEE_WORKBOOK_HEADERS];

    headers[0] = "Employee ID";

    expect(() =>
      validateEmployeeWorkbookHeaders(headers)
    ).toThrow(/Invalid workbook heading at column 1/);
  });
});

describe("employeeWorkbookRowFromArray", () => {
  it("maps values by column position", () => {
    const cells: unknown[] = [];

    cells[0] = "EMP0001";
    cells[2] = "John";
    cells[3] = "Doe";

    expect(employeeWorkbookRowFromArray(cells)).toEqual({
      employeeID: "EMP0001",
      firstName: "John",
      lastName: "Doe",
    });
  });

  it("omits blank cells", () => {
    const cells: unknown[] = [];

    cells[0] = "EMP0001";
    cells[2] = "John";
    cells[3] = "";

    expect(employeeWorkbookRowFromArray(cells)).toEqual({
      employeeID: "EMP0001",
      firstName: "John",
    });
  });

  it("preserves values in duplicate-heading columns separately", () => {
    const duplicateGroups = new Map<string, number[]>();

    for (const column of EMPLOYEE_WORKBOOK_COLUMNS) {
      const indexes = duplicateGroups.get(column.header) ?? [];
      indexes.push(column.index);
      duplicateGroups.set(column.header, indexes);
    }

    const duplicate = [...duplicateGroups.entries()].find(
      ([, indexes]) => indexes.length > 1
    );

    expect(duplicate).toBeDefined();

    const [header, indexes] = duplicate!;
    const cells: unknown[] = [];

    indexes.forEach((index, position) => {
      cells[index] = `VALUE_${position + 1}`;
    });

    const result = employeeWorkbookRowFromArray(cells);

    indexes.forEach((index, position) => {
      const key = EMPLOYEE_WORKBOOK_COLUMNS[index].key;
      expect(result[key]).toBe(`VALUE_${position + 1}`);
    });

    expect(header).toBeTruthy();
  });

  it("rejects unsafe numeric integers", () => {
    const cells: unknown[] = [];

    cells[0] = Number.MAX_SAFE_INTEGER + 1;

    expect(() => employeeWorkbookRowFromArray(cells)).toThrow(
      /Excel may have rounded this value/
    );
  });

  it("rejects non-empty values beyond the 167 expected columns", () => {
    const cells: unknown[] = [];

    cells[0] = "EMP0001";
    cells[167] = "UNEXPECTED";

    expect(() => employeeWorkbookRowFromArray(cells)).toThrow(
      /values beyond column 167/
    );
  });
});

describe("employeeWorkbookRowsFromArray", () => {
  it("validates headers and skips completely blank rows", () => {
    const sheetRows: unknown[][] = [
      [...EMPLOYEE_WORKBOOK_HEADERS],
      ["EMP0001", "", "John", "Doe"],
      [],
      ["", "", "", ""],
      ["EMP0002", "", "Jane", "Smith"],
    ];

    expect(employeeWorkbookRowsFromArray(sheetRows)).toEqual([
      {
        employeeID: "EMP0001",
        firstName: "John",
        lastName: "Doe",
      },
      {
        employeeID: "EMP0002",
        firstName: "Jane",
        lastName: "Smith",
      },
    ]);
  });

  it("rejects a sheet without a header row", () => {
    expect(() => employeeWorkbookRowsFromArray([])).toThrow(
      /workbook is empty/
    );
  });

  it("rejects invalid headers before processing employee rows", () => {
    const sheetRows: unknown[][] = [
      ["Wrong Header"],
      ["EMP0001"],
    ];

    expect(() => employeeWorkbookRowsFromArray(sheetRows)).toThrow(
      /Expected exactly 167 columns/
    );
  });
});
