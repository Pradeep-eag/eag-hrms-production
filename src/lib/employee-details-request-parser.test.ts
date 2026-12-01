import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { parseEmployeeDetailsWorkbook } from "@/lib/employee-details-request-parser";
import { EMPLOYEE_WORKBOOK_HEADERS } from "@/lib/employee-workbook";

function workbookBytes(row: XLSX.CellObject[] | string[], sheetName = "Employee Master") {
  const sheet = XLSX.utils.aoa_to_sheet([EMPLOYEE_WORKBOOK_HEADERS, row]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName);
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

describe("parseEmployeeDetailsWorkbook", () => {
  it("reads a filled-in template", () => {
    const result = parseEmployeeDetailsWorkbook(workbookBytes(["EMP001"]));
    expect(result).toHaveProperty("requestedChanges");
    expect(result).toHaveProperty("errors");
  });

  it("rejects formulas in uploaded cells", () => {
    const bytes = workbookBytes([{ t: "n", v: 2, f: "1+1" }]);
    expect(() => parseEmployeeDetailsWorkbook(bytes)).toThrow(/Formulas are not allowed/);
  });

  it("rejects a workbook with the wrong sheet name", () => {
    expect(() => parseEmployeeDetailsWorkbook(workbookBytes(["EMP001"], "Sheet1"))).toThrow(/Employee Master/);
  });

  it("rejects a file that is not a workbook", () => {
    expect(() => parseEmployeeDetailsWorkbook(Buffer.from("not excel"))).toThrow();
  });
});
