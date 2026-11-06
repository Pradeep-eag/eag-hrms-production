import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError, readJson } from "@/lib/api";
import { employeeFieldScope } from "@/lib/employee-scope";
import {
  ATTENDANCE_STATUSES,
  CORRECTION_STATUSES,
  checkTimes,
  isDateString,
  istDateTime,
  type AttendanceStatus,
} from "@/lib/attendance";
import type { Permission } from "@/lib/permissions";
import AttendanceCorrection from "@/models/AttendanceCorrection";
import Employee from "@/models/Employee";
import "@/models/User";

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
      .populate("requestedBy", "name")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    return NextResponse.json({ success: true, corrections });
  } catch (error) {
    console.error("Get corrections error:", error);
    return jsonError("Failed to fetch correction requests", 500);
  }
}

// POST /api/attendance/corrections
// { employee?, date, status?: "Present" | "Absent" | "Leave", checkIn?: "HH:MM", checkOut?: "HH:MM", reason }
// Without `employee` (or with my own id) → a request for my own attendance.
// With another employee → HR raising a change for them. Either way nothing
// changes until the request is approved.
export async function POST(request: Request) {
  const auth = await authorize(["attendance.mark", "attendance.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const target = body?.employee || auth.user.employeeId;
    const forSelf = target === auth.user.employeeId;
    const date = body?.date;
    const requestedStatus = body?.status ?? "Present";
    const checkIn = body?.checkIn || undefined;
    const checkOut = body?.checkOut || undefined;
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

    if (!target) return jsonError("Your login is not linked to an employee record", 400);
    if (!isValidObjectId(target)) return jsonError("Select an employee", 400);
    const can = (p: Permission) => auth.user.permissions.includes(p);
    if (forSelf ? !can("attendance.mark") : !can("attendance.manage")) {
      return jsonError("You do not have permission to do this", 403);
    }

    if (!isDateString(date)) return jsonError("Enter a valid date", 400);
    if (!(ATTENDANCE_STATUSES as readonly unknown[]).includes(requestedStatus)) {
      return jsonError("Select a valid status", 400);
    }
    const present = requestedStatus === "Present";
    if (present && !checkIn) return jsonError("Enter the check-in time", 400);
    const timeError = present
      ? checkTimes(date, checkIn as string, checkOut as string | undefined)
      : checkTimes(date);
    if (timeError) return jsonError(timeError, 400);
    if (!reason) return jsonError("Please give a reason", 400);
    if (reason.length > 500) return jsonError("Reason must be 500 characters or fewer", 400);

    await connectDB();

    if (!forSelf && !(await Employee.exists({ _id: target }))) return jsonError("Employee not found", 404);

    if (await AttendanceCorrection.exists({ employee: target, date, status: "Pending" })) {
      return jsonError("There is already a pending request for this date", 409);
    }

    const correction = await AttendanceCorrection.create({
      employee: target,
      date,
      requestedStatus: requestedStatus as AttendanceStatus,
      checkIn: present ? istDateTime(date, checkIn as string) : undefined,
      checkOut: present && checkOut ? istDateTime(date, checkOut as string) : undefined,
      reason,
      requestedBy: auth.user.id,
    });

    return NextResponse.json(
      { success: true, message: "Request sent to Correction Requests for approval", correction },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create correction error:", error);
    return jsonError("Failed to submit correction request", 500);
  }
}
