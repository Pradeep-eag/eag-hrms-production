import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { escapeRegex, jsonError } from "@/lib/api";
import { PAYSLIP_STATUSES, isMonthString } from "@/lib/payroll";
import Payslip from "@/models/Payslip";

const MAX_PAGE_SIZE = 100;
const MAX_EXPORT_ROWS = 5000;

// GET /api/payroll?mine=1                       → my published payslips
// GET /api/payroll?month=&q=&status=&page=      → all payslips (payroll staff)
// GET /api/payroll?month=YYYY-MM&format=csv     → payroll report (payroll staff)
export async function GET(request: Request) {
  const auth = await authorize(["payroll.manage", "payroll.read.self"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const mine = searchParams.get("mine") === "1";
    const isPayroll = auth.user.permissions.includes("payroll.manage");
    if (!mine && !isPayroll) return jsonError("You do not have permission to do this", 403);

    await connectDB();

    if (mine) {
      if (!auth.user.employeeId) return NextResponse.json({ success: true, payslips: [] });
      // Drafts are still being checked by HR, so employees only see published ones
      const payslips = await Payslip.find({ employee: auth.user.employeeId, status: "Published" })
        .select("month gross totalDeductions net paidDays workingDays publishedAt")
        .sort({ month: -1 })
        .limit(120)
        .lean();
      return NextResponse.json({ success: true, payslips });
    }

    const filters: Record<string, unknown>[] = [];
    const month = searchParams.get("month");
    if (month) {
      if (!isMonthString(month)) return jsonError("Invalid month", 400);
      filters.push({ month });
    }
    const status = searchParams.get("status");
    if (status) {
      if (!(PAYSLIP_STATUSES as readonly string[]).includes(status)) return jsonError("Invalid status", 400);
      filters.push({ status });
    }
    const q = searchParams.get("q")?.trim();
    if (q) {
      const pattern = new RegExp(escapeRegex(q), "i");
      filters.push({ $or: [{ employeeName: pattern }, { employeeCode: pattern }] });
    }
    const where = filters.length ? { $and: filters } : {};

    if (searchParams.get("format") === "csv") {
      if (!month) return jsonError("Choose a month to export", 400);
      const rows = await Payslip.find(where).sort({ employeeCode: 1 }).limit(MAX_EXPORT_ROWS).lean();
      return csvResponse(rows, month);
    }

    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(searchParams.get("limit")) || 50));
    const [payslips, total, totals] = await Promise.all([
      Payslip.find(where).sort({ month: -1, employeeCode: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      Payslip.countDocuments(where),
      Payslip.aggregate<{ _id: string; count: number; gross: number; net: number }>([
        { $match: where },
        { $group: { _id: "$status", count: { $sum: 1 }, gross: { $sum: "$gross" }, net: { $sum: "$net" } } },
      ]),
    ]);

    return NextResponse.json({ success: true, payslips, total, page, limit, totals });
  } catch (error) {
    console.error("Get payroll error:", error);
    return jsonError("Failed to fetch payroll", 500);
  }
}

function csvResponse(
  rows: {
    employeeCode: string; employeeName: string; department?: string; designation?: string; workingDays: number;
    paidDays: number; lopDays: number; gross: number; lopDeduction: number; totalDeductions: number; net: number;
    status: string;
  }[],
  month: string
) {
  // Quote every cell and neutralise leading = + - @ so Excel never runs it as a formula
  const cell = (value: string | number) => `"${String(value).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const table = [
    ["Employee ID", "Name", "Department", "Designation", "Working Days", "Paid Days", "LOP Days", "Gross", "LOP Deduction", "Total Deductions", "Net Pay", "Status"],
    ...rows.map((r) => [
      r.employeeCode, r.employeeName, r.department ?? "", r.designation ?? "", r.workingDays, r.paidDays, r.lopDays,
      r.gross.toFixed(2), r.lopDeduction.toFixed(2), r.totalDeductions.toFixed(2), r.net.toFixed(2), r.status,
    ]),
  ];
  const csv = table.map((row) => row.map(cell).join(",")).join("\r\n");
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="payroll_${month}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
