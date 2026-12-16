import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { jsonError, readJson } from "@/lib/api";
import { istDate } from "@/lib/attendance";
import { formatMonth, isMonthString } from "@/lib/payroll";
import { runPayroll } from "@/lib/payroll-run";

// POST /api/payroll/run  { month: "YYYY-MM" }
// Generates (or refreshes) Draft payslips for the month. Run it again after
// fixing attendance or salaries; published payslips are never changed.
export async function POST(request: Request) {
  const auth = await authorize(["payroll.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await readJson(request)) as { month?: unknown } | null;
    const month = body?.month;
    if (!isMonthString(month)) return jsonError("Choose a valid month", 400);
    if (month > istDate().slice(0, 7)) return jsonError("Payroll cannot be run for a future month", 400);

    await connectDB();
    const result = await runPayroll(month, auth.user);

    const parts = [`${result.generated} draft payslip${result.generated === 1 ? "" : "s"} generated for ${formatMonth(month)}`];
    if (result.skippedPublished) parts.push(`${result.skippedPublished} already published (unchanged)`);
    if (result.missingSalary.length) parts.push(`${result.missingSalary.length} skipped with no salary set`);

    return NextResponse.json({ success: true, message: parts.join("; "), ...result });
  } catch (error) {
    console.error("Run payroll error:", error);
    return jsonError("Failed to run payroll", 500);
  }
}
