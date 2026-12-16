import type { SalaryLine } from "@/lib/payroll";

export type SalaryRecord = {
  _id: string;
  effectiveFrom: string;
  basic: number;
  allowances: SalaryLine[];
  deductions: SalaryLine[];
  paymentMode: string;
  bankName?: string;
  accountNumber?: string; // masked unless the viewer is payroll staff
  ifsc?: string;
  createdBy?: { name: string } | null;
  createdAt: string;
};

export type PayslipRow = {
  _id: string;
  month: string;
  employee: string;
  employeeCode: string;
  employeeName: string;
  department?: string;
  designation?: string;
  gross: number;
  workingDays: number;
  paidDays: number;
  lopDays: number;
  lopDeduction: number;
  totalDeductions: number;
  net: number;
  status: "Draft" | "Published";
  publishedAt?: string;
};

export const pdfUrl = (id: string, download = false) => `/api/payroll/${id}/pdf${download ? "?download=1" : ""}`;
