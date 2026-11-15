import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { jsonError, readJson } from "@/lib/api";
import { formatMonth, isMonthString } from "@/lib/payroll";
import Payslip from "@/models/Payslip";

// POST /api/payroll/publish  { month: "YYYY-MM" }
// Publishes every Draft payslip of the month. Published payslips are final:
// employees can see and download them, and payroll runs no longer change them.
export async function POST(request: Request) {
  const auth = await authorize(["payroll.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await readJson(request)) as { month?: unknown } | null;
    const month = body?.month;
    if (!isMonthString(month)) return jsonError("Choose a valid month", 400);

    await connectDB();
    const { modifiedCount } = await Payslip.updateMany(
      { month, status: "Draft" },
      { $set: { status: "Published", publishedBy: auth.user.id, publishedAt: new Date() } }
    );
    if (!modifiedCount) return jsonError("There are no draft payslips to publish for this month", 400);

    return NextResponse.json({
      success: true,
      message: `${modifiedCount} payslip${modifiedCount === 1 ? "" : "s"} published for ${formatMonth(month)}`,
      published: modifiedCount,
    });
  } catch (error) {
    console.error("Publish payroll error:", error);
    return jsonError("Failed to publish payroll", 500);
  }
}
