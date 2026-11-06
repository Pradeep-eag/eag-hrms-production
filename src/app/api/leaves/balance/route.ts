import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError } from "@/lib/api";
import { employeeReadScope } from "@/lib/employee-access";
import { istDate } from "@/lib/attendance";
import { leaveBalances } from "@/lib/leave-balance";
import Employee from "@/models/Employee";

// GET /api/leaves/balance?employee=&year=  (defaults: me, this year)
export async function GET(request: Request) {
  const auth = await authorize(["leave.read"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const employee = searchParams.get("employee") ?? auth.user.employeeId;
    const year = searchParams.get("year") ?? istDate().slice(0, 4);

    if (!isValidObjectId(employee)) return jsonError("Employee not found", 404);
    if (!/^\d{4}$/.test(year)) return jsonError("Invalid year", 400);

    await connectDB();

    const scope = employeeReadScope(auth.user);
    if (!scope || !(await Employee.exists({ $and: [{ _id: employee }, scope] }))) {
      return jsonError("Employee not found", 404);
    }

    return NextResponse.json({ success: true, year, balances: await leaveBalances(employee, year) });
  } catch (error) {
    console.error("Leave balance error:", error);
    return jsonError("Failed to fetch leave balance", 500);
  }
}
