// Employee bank details: rules shared by the API and the UI (no database code).
// Modelled on common Indian HRMS portals: holder name, bank, account number
// (entered twice), IFSC, branch and account type, verified by HR.

export const ACCOUNT_TYPES = ["Savings", "Current", "Salary"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const BANK_STATUSES = ["Pending", "Verified"] as const;
export type BankStatus = (typeof BANK_STATUSES)[number];

export type BankInput = {
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  branch: string;
  accountType: AccountType;
};

// "XXXXXX1234": only the last 4 digits are shown outside HR
export function maskAccountNumber(n?: string | null) {
  if (!n) return "";
  return `${"X".repeat(Math.max(0, n.length - 4))}${n.slice(-4)}`;
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

// Validates a full set of bank details. `confirmAccountNumber` is checked only
// when sent (the form sends it; the bulk spreadsheet does not).
export function validateBank(body: unknown): { data?: BankInput; error?: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const accountHolderName = text(b.accountHolderName).replace(/\s+/g, " ");
  const bankName = text(b.bankName).replace(/\s+/g, " ");
  const accountNumber = text(b.accountNumber).replace(/[\s-]/g, "");
  const ifsc = text(b.ifsc).toUpperCase();
  const branch = text(b.branch).replace(/\s+/g, " ");
  const type = text(b.accountType) || "Savings";
  const accountType = ACCOUNT_TYPES.find((t) => t.toLowerCase() === type.toLowerCase());

  if (!accountHolderName || accountHolderName.length > 100) return { error: "Account holder name is required (max 100 characters)" };
  if (!/^[A-Za-z][A-Za-z .'-]*$/.test(accountHolderName)) return { error: "Account holder name can only contain letters, spaces, dots and hyphens" };
  if (!bankName || bankName.length > 100) return { error: "Bank name is required (max 100 characters)" };
  if (/[^\d]/.test(accountNumber)) {
    return { error: "Account number must contain digits only (in Excel, format the column as Text and type it again)" };
  }
  if (!/^\d{9,18}$/.test(accountNumber)) return { error: "Account number must be 9 to 18 digits" };
  if (b.confirmAccountNumber !== undefined && text(b.confirmAccountNumber).replace(/[\s-]/g, "") !== accountNumber) {
    return { error: "The account numbers do not match" };
  }
  // IFSC: 4 letters (bank), 0, then 6 letters/digits (branch), e.g. HDFC0001234
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return { error: "Enter a valid IFSC code, e.g. HDFC0001234" };
  if (branch.length > 100) return { error: "Branch must be 100 characters or fewer" };
  if (!accountType) return { error: "Account type must be Savings, Current or Salary" };

  return { data: { accountHolderName, bankName, accountNumber, ifsc, branch, accountType } };
}
