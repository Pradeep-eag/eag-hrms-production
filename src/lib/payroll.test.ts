import { describe, expect, it } from "vitest";
import { computePay, maskAccount, monthBounds, salaryTotals, validateSalary } from "@/lib/payroll";

const salary = {
  basic: 30000,
  allowances: [{ name: "HRA", amount: 12000 }, { name: "Conveyance", amount: 1600 }],
  deductions: [{ name: "PF", amount: 1800 }, { name: "Professional Tax", amount: 200 }],
};

describe("salaryTotals", () => {
  it("adds allowances to basic and subtracts deductions", () => {
    expect(salaryTotals(salary)).toEqual({ gross: 43600, totalDeductions: 2000, net: 41600 });
  });
});

describe("computePay", () => {
  it("pays the full net with no loss of pay", () => {
    expect(computePay(salary, 22, 0)).toMatchObject({ paidDays: 22, lopDeduction: 0, net: 41600 });
  });

  it("takes a per-day share of gross for unpaid days", () => {
    // 43600 / 20 = 2180 per day, 2 days unpaid
    const pay = computePay(salary, 20, 2);
    expect(pay).toMatchObject({ paidDays: 18, lopDays: 2, lopDeduction: 4360, totalDeductions: 6360, net: 37240 });
    expect(pay.gross - pay.totalDeductions).toBe(pay.net);
  });

  it("never goes below zero or beyond the working days", () => {
    expect(computePay(salary, 20, 25)).toMatchObject({ lopDays: 20, net: 0 });
    expect(computePay(salary, 0, 0)).toMatchObject({ net: 41600 });
  });

  it("rounds to paise", () => {
    expect(computePay({ basic: 10000, allowances: [], deductions: [] }, 21, 1).lopDeduction).toBe(476.19);
  });
});

describe("monthBounds", () => {
  it("handles month lengths and leap years", () => {
    expect(monthBounds("2028-02")).toEqual({ first: "2028-02-01", last: "2028-02-29" });
    expect(monthBounds("2026-11")).toEqual({ first: "2026-11-01", last: "2026-11-30" });
  });
});

describe("maskAccount", () => {
  it("shows only the last 4 digits", () => {
    expect(maskAccount("123456789012")).toBe("XXXXXXXX9012");
    expect(maskAccount("")).toBe("");
  });
});

describe("validateSalary", () => {
  const valid = {
    effectiveFrom: "2026-11-01",
    ...salary,
    paymentMode: "Bank Transfer",
    bankName: "HDFC Bank",
    accountNumber: "1234 5678 9012",
    ifsc: "hdfc0001234",
  };

  it("accepts and normalises a valid structure", () => {
    const { data, error } = validateSalary(valid);
    expect(error).toBeUndefined();
    expect(data).toMatchObject({ accountNumber: "123456789012", ifsc: "HDFC0001234" });
  });

  it("rejects bad input", () => {
    expect(validateSalary({ ...valid, basic: 0 }).error).toMatch(/more than zero/);
    expect(validateSalary({ ...valid, basic: 100.555 }).error).toMatch(/decimal/);
    expect(validateSalary({ ...valid, ifsc: "HDFC1234" }).error).toMatch(/IFSC/);
    expect(validateSalary({ ...valid, deductions: [{ name: "Loan", amount: 99999 }] }).error).toMatch(/gross/);
    expect(validateSalary({ ...valid, allowances: [{ name: "HRA", amount: 1 }, { name: "hra", amount: 2 }] }).error).toMatch(/twice/);
    expect(validateSalary({ ...valid, effectiveFrom: "2026-02-30" }).error).toMatch(/date/);
  });

  it("needs no bank details for cash and drops any that were sent", () => {
    const { data } = validateSalary({ ...valid, paymentMode: "Cash", ifsc: "bad" });
    expect(data).not.toHaveProperty("accountNumber");
  });
});
