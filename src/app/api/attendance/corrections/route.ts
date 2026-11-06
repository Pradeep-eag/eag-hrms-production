import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { jsonError, readJson } from "@/lib/api";
import { employeeFieldScope } from "@/lib/employee-scope";
import { CORRECTION_STATUSES, checkTimes, isDateString, istDateTime } from "@/lib/attendance";
import AttendanceCorrection from "@/models/AttendanceCorrection";
import "@/models/Employee";

// GET /api/attendance/corrections?mine=1&status=Pending
// mine=1 → my own requests. Otherwise → requests I may review (HR: all, manager: team).
export async function GET(request: Request) {
  const auth = await authorize(["attendance.mark", "attendance.correction.review"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const filters: Record<string, unknown>[] = [];

    if (searchParams.get("mine") === "1") {
      if (!auth.user.employeeId) return NextResponse.json({ success: true, corrections: [] });
      filters.push({ employee: auth.user.employeeId });
    } else {
      if (!auth.user.permissions.includes("attendance.correction.review")) {
        return jsonError("You do not have permission to do this", 403);
      }
      const scope = await employeeFieldScope(auth.user);
      if (!scope) return NextResponse.json({ success: true, corrections: [] });
      filters.push(scope);
      // Nobody reviews their own request
      if (auth.user.employeeId) filters.push({ employee: { $ne: auth.user.employeeId } });
    }

    const status = searchParams.get("status");
    if (status) {
      if (!(CORRECTION_STATUSES as readonly string[]).includes(status)) {
        return jsonError("Invalid status", 400);
      }
      filters.push({ status });
    }

    const corrections = await AttendanceCorrection.find({ $and: filters })
      .populate("employee", "employeeId firstName lastName")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    return NextResponse.json({ success: true, corrections });
  } catch (error) {
    console.error("Get corrections error:", error);
    return jsonError("Failed to fetch correction requests", 500);
  }
}

// POST /api/attendance/corrections  { date, checkIn: "HH:MM", checkOut?: "HH:MM", reason }
export async function POST(request: Request) {
  const auth = await authorize(["attendance.mark"]);
  if (!auth.ok) return auth.response;

  const employeeId = auth.user.employeeId;
  if (!employeeId) return jsonError("Your login is not linked to an employee record", 400);

  try {
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const date = body?.date;
    const checkIn = body?.checkIn;
    const checkOut = body?.checkOut || undefined;
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

    if (!isDateString(date)) return jsonError("Enter a valid date", 400);
    if (!checkIn) return jsonError("Enter the check-in time", 400);
    const timeError = checkTimes(date, checkIn as string, checkOut as string | undefined);
    if (timeError) return jsonError(timeError, 400);
    if (!reason) return jsonError("Please give a reason", 400);
    if (reason.length > 500) return jsonError("Reason must be 500 characters or fewer", 400);

    await connectDB();

    if (await AttendanceCorrection.exists({ employee: employeeId, date, status: "Pending" })) {
      return jsonError("You already have a pending request for this date", 409);
    }

    const correction = await AttendanceCorrection.create({
      employee: employeeId,
      date,
      checkIn: istDateTime(date, checkIn as string),
      checkOut: checkOut ? istDateTime(date, checkOut as string) : undefined,
      reason,
      requestedBy: auth.user.id,
    });

    return NextResponse.json(
      { success: true, message: "Correction request submitted", correction },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create correction error:", error);
    return jsonError("Failed to submit correction request", 500);
  }
}
