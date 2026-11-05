import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isDuplicateKeyError, jsonError } from "@/lib/api";
import { istDate } from "@/lib/attendance";
import Attendance from "@/models/Attendance";
import Employee from "@/models/Employee";

// POST /api/attendance/check-in  (always for the logged-in employee, today)
export async function POST() {
  const auth = await authorize(["attendance.mark"]);
  if (!auth.ok) return auth.response;

  const employeeId = auth.user.employeeId;
  if (!employeeId) return jsonError("Your login is not linked to an employee record", 400);

  try {
    await connectDB();

    const employee = await Employee.findById(employeeId).select("employmentStatus").lean();
    if (!employee || employee.employmentStatus === "Exited") {
      return jsonError("Exited employees cannot mark attendance", 403);
    }

    const now = new Date();
    // Matches only a day without a check-in. If today already has one, the
    // upsert tries to insert a second record and the unique index rejects it.
    await Attendance.updateOne(
      { employee: employeeId, date: istDate(now), checkIn: { $exists: false } },
      { $set: { checkIn: now, status: "Present" } },
      { upsert: true }
    );

    return NextResponse.json({ success: true, message: "Checked in", checkIn: now });
  } catch (error) {
    if (isDuplicateKeyError(error)) return jsonError("You have already checked in today", 409);
    console.error("Check-in error:", error);
    return jsonError("Failed to check in", 500);
  }
}
