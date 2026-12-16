import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { formatMonth } from "@/lib/payroll";
import type { IPayslip } from "@/models/Payslip";

type PayslipData = Pick<
  IPayslip,
  | "month" | "employeeCode" | "employeeName" | "designation" | "department" | "basic" | "allowances"
  | "deductions" | "gross" | "workingDays" | "paidDays" | "lopDays" | "lopDeduction" | "totalDeductions"
  | "net" | "paymentMode" | "bankName" | "accountLast4"
>;

const NAVY = rgb(0.06, 0.15, 0.28);
const GREY = rgb(0.4, 0.45, 0.52);
const LINE = rgb(0.85, 0.87, 0.9);

// The built-in PDF fonts only cover Latin-1, so other characters become "?"
// and the rupee sign is written as "Rs."
const safe = (text: string) => text.replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
const money = (n: number) =>
  `Rs. ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// A one-page A4 payslip
export async function payslipPdf(p: PayslipData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Payslip ${p.month} ${p.employeeCode}`);
  doc.setAuthor("EAG Softwares");
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const left = 50;
  const right = 545;
  let y = 790;

  const text = (s: string, x: number, at: number, opts: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb> } = {}) =>
    page.drawText(safe(s), { x, y: at, size: opts.size ?? 10, font: opts.f ?? font, color: opts.color ?? rgb(0.1, 0.12, 0.16) });
  const textRight = (s: string, xRight: number, at: number, f: PDFFont = font, size = 10) =>
    text(s, xRight - f.widthOfTextAtSize(safe(s), size), at, { f, size });
  const rule = (at: number, pg: PDFPage = page) =>
    pg.drawLine({ start: { x: left, y: at }, end: { x: right, y: at }, thickness: 0.75, color: LINE });

  // Header
  page.drawRectangle({ x: 0, y: 770, width: 595.28, height: 72, color: NAVY });
  text("EAG Softwares", left, 808, { size: 18, f: bold, color: rgb(1, 1, 1) });
  text("Human Resources", left, 790, { size: 10, color: rgb(0.8, 0.85, 0.92) });
  const title = `Payslip for ${formatMonth(p.month)}`;
  page.drawText(safe(title), { x: right - bold.widthOfTextAtSize(title, 13), y: 800, size: 13, font: bold, color: rgb(1, 1, 1) });
  y = 740;

  // Employee details, two columns
  const details: [string, string][] = [
    ["Employee Name", p.employeeName],
    ["Employee ID", p.employeeCode],
    ["Designation", p.designation || "-"],
    ["Department", p.department || "-"],
    ["Working Days", String(p.workingDays)],
    ["Paid Days", String(p.paidDays)],
    ["Payment Mode", p.paymentMode],
    ["Bank Account", p.bankName ? `${p.bankName}${p.accountLast4 ? ` (ending ${p.accountLast4})` : ""}` : "-"],
  ];
  details.forEach(([label, value], i) => {
    const x = i % 2 === 0 ? left : 310;
    const at = y - Math.floor(i / 2) * 32;
    text(label, x, at, { size: 8, color: GREY });
    text(value, x, at - 11, { f: bold });
  });
  y -= Math.ceil(details.length / 2) * 32 + 8;
  rule(y);
  y -= 26;

  // Earnings and deductions side by side
  const earnings: [string, number][] = [["Basic Salary", p.basic], ...p.allowances.map((a) => [a.name, a.amount] as [string, number])];
  const deductions: [string, number][] = [
    ...(p.lopDays > 0 ? [[`Loss of Pay (${p.lopDays} day${p.lopDays === 1 ? "" : "s"})`, p.lopDeduction] as [string, number]] : []),
    ...p.deductions.map((d) => [d.name, d.amount] as [string, number]),
  ];
  const mid = 297;
  text("EARNINGS", left, y, { size: 9, f: bold, color: GREY });
  text("DEDUCTIONS", mid + 12, y, { size: 9, f: bold, color: GREY });
  y -= 8;
  rule(y);
  const rows = Math.max(earnings.length, deductions.length, 1);
  for (let i = 0; i < rows; i++) {
    const at = y - 18 - i * 18;
    if (earnings[i]) {
      text(earnings[i][0], left, at);
      textRight(money(earnings[i][1]), mid - 12, at);
    }
    if (deductions[i]) {
      text(deductions[i][0], mid + 12, at);
      textRight(money(deductions[i][1]), right, at);
    }
  }
  y -= 18 * rows + 14;
  rule(y);
  y -= 18;
  text("Gross Earnings", left, y, { f: bold });
  textRight(money(p.gross), mid - 12, y, bold);
  text("Total Deductions", mid + 12, y, { f: bold });
  textRight(money(p.totalDeductions), right, y, bold);
  y -= 44;

  // Net pay
  page.drawRectangle({ x: left, y: y - 16, width: right - left, height: 40, color: rgb(0.94, 0.96, 0.98), borderColor: LINE, borderWidth: 0.75 });
  text("NET PAY", left + 14, y, { size: 11, f: bold, color: NAVY });
  textRight(money(p.net), right - 14, y, bold, 14);

  text("This is a system-generated payslip and does not need a signature.", left, 60, { size: 8, color: GREY });

  return doc.save();
}
