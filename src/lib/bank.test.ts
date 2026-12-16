import { describe, expect, it } from "vitest";
import { maskAccountNumber, validateBank } from "@/lib/bank";

const valid = {
  accountHolderName: "Priya  Sharma",
  bankName: "HDFC Bank",
  accountNumber: "5010 0123 4567 89",
  confirmAccountNumber: "50100123456789",
  ifsc: "hdfc0001234",
  branch: "Koramangala",
  accountType: "savings",
};

describe("validateBank", () => {
  it("accepts and normalises valid details", () => {
    const { data, error } = validateBank(valid);
    expect(error).toBeUndefined();
    expect(data).toEqual({
      accountHolderName: "Priya Sharma",
      bankName: "HDFC Bank",
      accountNumber: "50100123456789",
      ifsc: "HDFC0001234",
      branch: "Koramangala",
      accountType: "Savings",
    });
  });

  it("reads numbers typed into a spreadsheet and defaults the type", () => {
    const { data } = validateBank({ ...valid, accountNumber: 50100123456789, confirmAccountNumber: undefined, accountType: "" });
    expect(data?.accountNumber).toBe("50100123456789");
    expect(data?.accountType).toBe("Savings");
  });

  it("rejects bad details", () => {
    expect(validateBank({ ...valid, confirmAccountNumber: "50100123456780" }).error).toMatch(/do not match/);
    expect(validateBank({ ...valid, accountNumber: "12345", confirmAccountNumber: undefined }).error).toMatch(/9 to 18 digits/);
    expect(validateBank({ ...valid, ifsc: "HDFC1001234" }).error).toMatch(/IFSC/);
    expect(validateBank({ ...valid, accountHolderName: "Priya123" }).error).toMatch(/letters/);
    expect(validateBank({ ...valid, accountType: "Fixed" }).error).toMatch(/Savings, Current or Salary/);
    expect(validateBank({ ...valid, bankName: "" }).error).toMatch(/Bank name/);
  });
});

describe("maskAccountNumber", () => {
  it("shows only the last 4 digits", () => {
    expect(maskAccountNumber("50100123456789")).toBe("XXXXXXXXXX6789");
    expect(maskAccountNumber(undefined)).toBe("");
  });
});
