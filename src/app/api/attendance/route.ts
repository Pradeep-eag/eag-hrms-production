import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { escapeRegex, isValidObjectId, jsonError, readJson } from "@/lib/api";
import { employeeFieldScope } from "@/lib/employee-scope";
import {
  ATTENDANCE_STATUSES,
  checkTimes,
  formatDuration,
  formatTime,
  isDateString,
  istDateTime,
  monthRange,
  type AttendanceStatus,
} from "@/lib/attendance";
import Attendance from "@/models/Attendance";
import Employee from "@/models/Employee";

const MAX_PAGE_SIZE = 100;
const MAX_EXPORT_ROWS = 10000;

type PopulatedEmployee = { _id: string; employeeId: string; firstName: string; lastName: string };

// GET /api/attendance?employee=&q=&month=YYYY-MM&from=&to=&status=&page=&limit=&format=csv
export async function GET(request: Request) {
  const auth = await authorize(["attendance.read"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const exportCsv = searchParams.get("format") === "csv";
    if (exportCsv && !auth.user.permissions.includes("attendance.manage")) {
      return jsonError("You do not have permission to export attendance", 403);
    }

    const scope = await employeeFieldScope(auth.user);
    if (!scope) return NextResponse.json({ success: true, records: [], total: 0, page: 1, limit: 0 });

    const filters: Record<string, unknown>[] = [scope];

    const employee = searchParams.get("employee");
    if (employee) {
      if (!isValidObjectId(employee)) return jsonError("Invalid employee", 400);
      filters.push({ employee });
    }

    // Search by employee name / ID / email
    const q = searchParams.get("q")?.trim();
    if (q) {
      const pattern = new RegExp(escapeRegex(q), "i");
      const ids = await Employee.find({
        $or: [{ firstName: pattern }, { lastName: pattern }, { employeeId: pattern }, { email: pattern }],
      }).distinct("_id");
      filters.push({ employee: { $in: ids } });
    }

    const month = searchParams.get("month");
    let from = searchParams.get("from");
    let to = searchParams.get("to");
    if (month) {
      const range = monthRange(month);
      if (!range) return jsonError("Invalid month", 400);
      ({ from, to } = range);
    }
    if (from && !isDateString(from)) return jsonError("Invalid from date", 400);
    if (to && !isDateString(to)) return jsonError("Invalid to date", 400);
    // Dates are "YYYY-MM-DD" strings, so string comparison is date order
    if (from || to) filters.push({ date: { ...(from && { $gte: from }), ...(to && { $lte: to }) } });

    const status = searchParams.get("status");
    if (status) {
      if (!(ATTENDANCE_STATUSES as readonly string[]).includes(status)) {
        return jsonError("Invalid status", 400);
      }
      filters.push({ status });
    }

    const where = filters.length === 1 ? filters[0] : { $and: filters };
    const query = Attendance.find(where)
      .populate<{ employee: PopulatedEmployee }>("employee", "employeeId firstName lastName")
      .sort({ date: -1, createdAt: -1 });

    if (exportCsv) {
      const records = await query.limit(MAX_EXPORT_ROWS).lean();
      return csvResponse(records, month ?? `${from ?? "start"}_to_${to ?? "today"}`);
    }

    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(searchParams.get("limit")) || 31));

    const [records, total] = await Promise.all([
      query.skip((page - 1) * limit).limit(limit).lean(),
      Attendance.countDocuments(where),
    ]);

    return NextResponse.json({ success: true, records, total, page, limit });
  } catch (error) {
    console.error("Get attendance error:", error);
    return jsonError("Failed to fetch attendance", 500);
  }
}

// PUT /api/attendance  (HR sets or corrects one employee's day)
// Body: { employee, date, status, checkIn?: "HH:MM", checkOut?: "HH:MM" }
export async function PUT(request: Request) {
  const auth = await authorize(["attendance.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const employee = body?.employee;
    const date = body?.date;
    const status = body?.status;
    const checkIn = body?.checkIn || undefined;
    const checkOut = body?.checkOut || undefined;

    if (!isValidObjectId(employee)) return jsonError("Select an employee", 400);
    // HR cannot approve their own changes: their attendance goes through a correction request
    if (employee === auth.user.employeeId) {
      return jsonError(
        "You cannot edit your own attendance. Submit a correction request from My Attendance instead.",
        403
      );
    }
    if (!isDateString(date)) return jsonError("Enter a valid date", 400);
    if (!(ATTENDANCE_STATUSES as readonly unknown[]).includes(status)) {
      return jsonError("Select a valid status", 400);
    }
    if (status === "Present" && !checkIn) return jsonError("A Present day needs a check-in time", 400);

    const timeError =
      status === "Present"
        ? checkTimes(date, checkIn as string | undefined, checkOut as string | undefined)
        : checkTimes(date);
    if (timeError) return jsonError(timeError, 400);

    await connectDB();

    if (!(await Employee.exists({ _id: employee }))) return jsonError("Employee not found", 404);

    const set: Record<string, unknown> = { status: status as AttendanceStatus, correctedBy: auth.user.id };
    const unset: Record<string, 1> = {};
    if (status === "Present") {
      set.checkIn = istDateTime(date, checkIn as string);
      if (checkOut) set.checkOut = istDateTime(date, checkOut as string);
      else unset.checkOut = 1;
    } else {
      // Absent / Leave days have no times
      unset.checkIn = 1;
      unset.checkOut = 1;
    }

    const record = await Attendance.findOneAndUpdate(
      { employee, date },
      { $set: set, $unset: unset },
      { upsert: true, returnDocument: "after", runValidators: true }
    ).lean();

    return NextResponse.json({ success: true, message: "Attendance updated", record });
  } catch (error) {
    console.error("Update attendance error:", error);
    return jsonError("Failed to update attendance", 500);
  }
}

function csvResponse(
  records: { date: string; status: string; checkIn?: Date; checkOut?: Date; employee: PopulatedEmployee | null }[],
  label: string
) {
  // Quote every cell and neutralise leading = + - @ so Excel never runs it as a formula
  const cell = (value: string) => `"${value.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [
    ["Employee ID", "Name", "Date", "Check In", "Check Out", "Working Hours", "Status"],
    ...records.map((r) => [
      r.employee?.employeeId ?? "",
      r.employee ? `${r.employee.firstName} ${r.employee.lastName}` : "",
      r.date,
      formatTime(r.checkIn),
      formatTime(r.checkOut),
      formatDuration(r.checkIn, r.checkOut),
      r.status,
    ]),
  ];
  const csv = rows.map((row) => row.map(cell).join(",")).join("\r\n");

  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="attendance_${label.replace(/[^\w-]/g, "")}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
