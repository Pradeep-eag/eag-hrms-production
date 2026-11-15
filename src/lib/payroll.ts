// Payroll helpers shared by the API and the UI (no database code here).
// Amounts are rupees with up to 2 decimals; months are "YYYY-MM" strings.
import { isDateString } from "@/lib/attendance";

export const PAYMENT_MODES = ["Bank Transfer", "Cheque", "Cash"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const PAYSLIP_STATUSES = ["Draft", "Published"] as const;
export type PayslipStatus = (typeof PAYSLIP_STATUSES)[number];

export const MAX_SALARY_LINES = 10;
const MAX_AMOUNT = 100_000_000; // ₹10 crore a month is a safe upper bound

export type SalaryLine = { name: string; amount: number };

export type SalaryInput = {
  basic: number;
  allowances: SalaryLine[];
  deductions: SalaryLine[];
};

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const sum = (lines: SalaryLine[]) => round2(lines.reduce((total, l) => total + l.amount, 0));

// Monthly gross, deductions and net for a full month with no loss of pay
export function salaryTotals(s: SalaryInput) {
  const gross = round2(s.basic + sum(s.allowances));
  const totalDeductions = sum(s.deductions);
  return { gross, totalDeductions, net: round2(gross - totalDeductions) };
}

// One month's pay. Loss of pay takes a share of gross per unpaid working day;
// fixed deductions are then taken from what was earned (never below zero).
export function computePay(s: SalaryInput, workingDays: number, lopDays: number) {
  const { gross, totalDeductions } = salaryTotals(s);
  const unpaid = Math.min(Math.max(0, lopDays), workingDays);
  const lopDeduction = workingDays > 0 ? round2((gross * unpaid) / workingDays) : 0;
  const earned = round2(gross - lopDeduction);
  const deductionsApplied = Math.min(totalDeductions, earned);
  return {
    gross,
    workingDays,
    paidDays: workingDays - unpaid,
    lopDays: unpaid,
    lopDeduction,
    totalDeductions: round2(deductionsApplied + lopDeduction),
    net: round2(earned - deductionsApplied),
  };
}

export function isMonthString(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { first: `${month}-01`, last: `${month}-${String(last).padStart(2, "0")}` };
}

export function formatMonth(month: string) {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatMoney(amount: number | null | undefined) {
  if (amount === null || amount === undefined) return "—";
  return `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// "XXXXXX1234" — employees and PDFs only ever see the last 4 digits
export function maskAccount(accountNumber?: string | null) {
  if (!accountNumber) return "";
  return `${"X".repeat(Math.max(0, accountNumber.length - 4))}${accountNumber.slice(-4)}`;
}

function amount(value: unknown, label: string, allowZero: boolean): number | string {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n)) return `${label} must be a number`;
  if (n < 0 || (!allowZero && n === 0)) return `${label} must be ${allowZero ? "zero or more" : "more than zero"}`;
  if (n > MAX_AMOUNT) return `${label} is too large`;
  if (round2(n) !== n) return `${label} can have at most 2 decimal places`;
  return n;
}

function lines(value: unknown, label: string): SalaryLine[] | string {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return `${label} must be a list`;
  if (value.length > MAX_SALARY_LINES) return `At most ${MAX_SALARY_LINES} ${label.toLowerCase()}`;
  const out: SalaryLine[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    const item = (raw ?? {}) as Record<string, unknown>;
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (!name || name.length > 50) return `Each item in ${label.toLowerCase()} needs a name (max 50 characters)`;
    if (seen.has(name.toLowerCase())) return `"${name}" appears twice in ${label.toLowerCase()}`;
    seen.add(name.toLowerCase());
    const a = amount(item.amount, `${name} amount`, true);
    if (typeof a === "string") return a;
    out.push({ name, amount: a });
  }
  return out;
}

// { effectiveFrom, basic, allowances: [{name, amount}], deductions: [...],
//   paymentMode, bankName?, accountNumber?, ifsc? }
export function validateSalary(body: unknown) {
  const b = (body ?? {}) as Record<string, unknown>;

  if (!isDateString(b.effectiveFrom)) return { error: "Enter a valid effective-from date" };
  const basic = amount(b.basic, "Basic salary", false);
  if (typeof basic === "string") return { error: basic };
  const allowances = lines(b.allowances, "Allowances");
  if (typeof allowances === "string") return { error: allowances };
  const deductions = lines(b.deductions, "Deductions");
  if (typeof deductions === "string") return { error: deductions };

  if (salaryTotals({ basic, allowances, deductions }).net < 0) {
    return { error: "Deductions cannot be more than the gross salary" };
  }

  const paymentMode = b.paymentMode ?? "Bank Transfer";
  if (!(PAYMENT_MODES as readonly unknown[]).includes(paymentMode)) return { error: "Invalid payment mode" };

  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const bankName = text(b.bankName);
  const accountNumber = text(b.accountNumber).replace(/\s+/g, "");
  const ifsc = text(b.ifsc).toUpperCase();

  if (paymentMode === "Bank Transfer") {
    if (!bankName || bankName.length > 100) return { error: "Bank name is required for bank transfer" };
    if (!/^\d{6,18}$/.test(accountNumber)) return { error: "Account number must be 6 to 18 digits" };
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return { error: "Enter a valid IFSC code (e.g. HDFC0001234)" };
  }

  return {
    data: {
      effectiveFrom: b.effectiveFrom,
      basic,
      allowances,
      deductions,
      paymentMode: paymentMode as PaymentMode,
      ...(paymentMode === "Bank Transfer" ? { bankName, accountNumber, ifsc } : {}),
    },
  };
}
