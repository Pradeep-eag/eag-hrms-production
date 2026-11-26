import { describe, expect, it } from "vitest";

import {
  buildEmployeeMasterSalary,
} from "@/lib/employee-master-salary";

import type { EmployeeWorkbookRow } from "@/lib/employee-workbook";

const existingSalary = {
  basic: 30000,
  allowances: [
    { name: "HRA", amount: 10000 },
    { name: "Travel Allowance", amount: 2000 },
  ],
  deductions: [
    { name: "Employee PF", amount: 1800 },
    { name: "Other Deduction", amount: 500 },
  ],
  paymentMode: "Bank Transfer",
  bankName: "HDFC Bank",
  accountNumber: "123456789012",
  ifsc: "HDFC0001234",
};

describe("buildEmployeeMasterSalary", () => {
  it("returns null when no salary fields are populated", () => {
    expect(
      buildEmployeeMasterSalary(
        { employeeID: "EAG001" } as EmployeeWorkbookRow,
        existingSalary
      )
    ).toBeNull();
  });

  it("rejects salary components without an effective date", () => {
    const result = buildEmployeeMasterSalary(
      {
        monthlyBasic: "35000",
      } as EmployeeWorkbookRow,
      existingSalary
    );

    expect(result).toEqual({
      error:
        "A salary effective date is required when monthly salary components are supplied.",
    });
  });

  it("rejects an effective date without salary components", () => {
    const result = buildEmployeeMasterSalary(
      {
        salaryEffectiveDateFYPresent: "2026-04-01",
      } as EmployeeWorkbookRow,
      existingSalary
    );

    expect(result).toEqual({
      error:
        "A salary effective date was supplied without any monthly salary components.",
    });
  });

  it("rejects salary revisions when no existing salary structure exists", () => {
    const result = buildEmployeeMasterSalary(
      {
        monthlyBasic: "35000",
        salaryEffectiveDateFYPresent: "2026-04-01",
      } as EmployeeWorkbookRow,
      null
    );

    expect(result).toHaveProperty("error");
  });

  it("updates populated components and preserves unlisted salary lines", () => {
    const result = buildEmployeeMasterSalary(
      {
        monthlyBasic: "35000",
        monthlyHRA: "12000",
        monthlyESI: "500",
        salaryEffectiveDateFYPresent: "2026-04-01",
      } as EmployeeWorkbookRow,
      existingSalary
    );

    expect(result).toHaveProperty("data");

    if (!result || !("data" in result)) {
      throw new Error("Expected valid salary data");
    }

    expect(result.data.basic).toBe(35000);
    expect(result.data.allowances).toContainEqual({
      name: "HRA",
      amount: 12000,
    });
    expect(result.data.allowances).toContainEqual({
      name: "Travel Allowance",
      amount: 2000,
    });
    expect(result.data.deductions).toContainEqual({
      name: "Employee PF",
      amount: 1800,
    });
    expect(result.data.deductions).toContainEqual({
      name: "Other Deduction",
      amount: 500,
    });
    expect(result.data.deductions).toContainEqual({
      name: "ESI",
      amount: 500,
    });
    expect(result.data.paymentMode).toBe("Bank Transfer");
    expect(result.data.bankName).toBe("HDFC Bank");
    expect(result.data.accountNumber).toBe("123456789012");
    expect(result.data.ifsc).toBe("HDFC0001234");
  });

  it("applies a populated zero amount instead of treating it as blank", () => {
    const result = buildEmployeeMasterSalary(
      {
        monthlyHRA: "0",
        salaryEffectiveDateFYPresent: "2026-04-01",
      } as EmployeeWorkbookRow,
      existingSalary
    );

    expect(result).toHaveProperty("data");

    if (!result || !("data" in result)) {
      throw new Error("Expected valid salary data");
    }

    expect(result.data.allowances).toContainEqual({
      name: "HRA",
      amount: 0,
    });
  });

  it("rejects invalid salary amounts", () => {
    const result = buildEmployeeMasterSalary(
      {
        monthlyBasic: "abc",
        salaryEffectiveDateFYPresent: "2026-04-01",
      } as EmployeeWorkbookRow,
      existingSalary
    );

    expect(result).toEqual({
      error:
        "Monthly Basic must be a non-negative amount with at most 2 decimal places.",
    });
  });

  it("rejects a zero basic salary", () => {
    const result = buildEmployeeMasterSalary(
      {
        monthlyBasic: "0",
        salaryEffectiveDateFYPresent: "2026-04-01",
      } as EmployeeWorkbookRow,
      existingSalary
    );

    expect(result).toEqual({
      error: "Monthly Basic must be greater than zero.",
    });
  });

  it("rejects invalid effective dates", () => {
    const result = buildEmployeeMasterSalary(
      {
        monthlyBasic: "35000",
        salaryEffectiveDateFYPresent: "01-04-2026",
      } as EmployeeWorkbookRow,
      existingSalary
    );

    expect(result).toEqual({
      error: "Enter a valid effective-from date",
    });
  });
});
