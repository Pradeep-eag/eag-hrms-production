import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { jsonError } from "@/lib/api";
import { istDate } from "@/lib/attendance";
import Attendance from "@/models/Attendance";

// POST /api/attendance/check-out  (always for the logged-in employee, today)
// shortcut: a shift that crosses midnight must be fixed with a correction request;
// support night shifts here if EAG ever runs them.
export async function POST() {
  const auth = await authorize(["attendance.mark"]);
  if (!auth.ok) return auth.response;

  const employeeId = auth.user.employeeId;
  if (!employeeId) return jsonError("Your login is not linked to an employee record", 400);

  try {
    await connectDB();

    const now = new Date();
    const today = istDate(now);
    const result = await Attendance.updateOne(
      { employee: employeeId, date: today, checkIn: { $exists: true }, checkOut: { $exists: false } },
      { $set: { checkOut: now } }
    );

    if (result.matchedCount === 0) {
      const record = await Attendance.findOne({ employee: employeeId, date: today }).lean();
      return jsonError(
        record?.checkOut ? "You have already checked out today" : "Please check in first",
        409
      );
    }

    return NextResponse.json({ success: true, message: "Checked out", checkOut: now });
  } catch (error) {
    console.error("Check-out error:", error);
    return jsonError("Failed to check out", 500);
  }
}
