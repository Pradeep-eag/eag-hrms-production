
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";

import { parseEmployeeFile } from "@/lib/employee-file-parser";

function makeFile(
  name: string,
  content: string,
  type = "text/plain"
): File {
  return new File([content], name, { type });
}

describe("parseEmployeeFile", () => {
  it("parses a tab-separated TXT employee table", async () => {
    const content = [
      "Employee ID\tFirst Name\tOfficial Email",
      "EAG001\tAmit\tamit@example.com",
      "EAG002\tPriya\tpriya@example.com",
    ].join("\n");

    const result = await parseEmployeeFile(
      makeFile("employees.txt", content)
    );

    expect(result.format).toBe("txt");
    expect(result.rows).toHaveLength(2);

    expect(result.rows[0]).toMatchObject({
      employeeId: "EAG001",
      firstName: "Amit",
      email: "amit@example.com",
    });

    expect(result.rows[1]).toMatchObject({
      employeeId: "EAG002",
      firstName: "Priya",
    });
  });

  it("parses labelled TXT employee details", async () => {
    const content = [
      "Employee ID: EAG003",
      "First Name: Rahul",
      "Official Email: rahul@example.com",
      "",
      "Employee ID: EAG004",
      "First Name: Neha",
      "Official Email: neha@example.com",
    ].join("\n");

    const result = await parseEmployeeFile(
      makeFile("employees.txt", content)
    );

    expect(result.rows).toHaveLength(2);

    expect(result.rows[0]).toMatchObject({
      employeeId: "EAG003",
      firstName: "Rahul",
      email: "rahul@example.com",
    });

    expect(result.rows[1]).toMatchObject({
      employeeId: "EAG004",
      firstName: "Neha",
    });
  });

  it("parses CSV employee data", async () => {
    const content = [
      "Employee ID,First Name,Official Email",
      "EAG005,Arun,arun@example.com",
      "EAG006,Meera,meera@example.com",
    ].join("\n");

    const result = await parseEmployeeFile(
      makeFile("employees.csv", content, "text/csv")
    );

    expect(result.format).toBe("csv");
    expect(result.rows).toHaveLength(2);

    expect(result.rows[0]).toMatchObject({
      employeeId: "EAG005",
      firstName: "Arun",
      email: "arun@example.com",
    });
  });

  it("parses XLSX employee data", async () => {
    const worksheet = XLSX.utils.aoa_to_sheet([
      ["Employee ID", "First Name", "Official Email"],
      ["EAG007", "Kiran", "kiran@example.com"],
      ["EAG008", "Anu", "anu@example.com"],
    ]);

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Employees");

    const bytes = XLSX.write(workbook, {
      type: "array",
      bookType: "xlsx",
    });

    const result = await parseEmployeeFile(
      new File([bytes], "employees.xlsx")
    );

    expect(result.format).toBe("xlsx");
    expect(result.rows).toHaveLength(2);

    expect(result.rows[0]).toMatchObject({
      employeeId: "EAG007",
      firstName: "Kiran",
    });
  });

  it("rejects files without an Employee ID heading", async () => {
    const content = [
      "First Name,Official Email",
      "Amit,amit@example.com",
    ].join("\n");

    await expect(
      parseEmployeeFile(makeFile("employees.csv", content))
    ).rejects.toThrow(/Employee ID/i);
  });

  it("rejects empty files", async () => {
    await expect(
      parseEmployeeFile(makeFile("employees.txt", ""))
    ).rejects.toThrow(/empty/i);
  });

  it("rejects unsupported file formats", async () => {
    await expect(
      parseEmployeeFile(makeFile("employees.doc", "sample"))
    ).rejects.toThrow(/Unsupported file format/i);
  });

  it("rejects files larger than 15 MB", async () => {
    const oversizedFile = {
      name: "employees.txt",
      size: 15 * 1024 * 1024 + 1,
    } as File;

    await expect(
      parseEmployeeFile(oversizedFile)
    ).rejects.toThrow(/15 MB/i);
  });

  it("rejects more than 500 employee records", async () => {
    const lines = [
      "Employee ID,First Name",
      ...Array.from(
        { length: 501 },
        (_, index) => `EAG${index + 1},Employee${index + 1}`
      ),
    ];

    const file = makeFile("employees.csv", lines.join("\n"));

    await expect(
      parseEmployeeFile(file)
    ).rejects.toThrow(/500 employees/i);
  });
});
