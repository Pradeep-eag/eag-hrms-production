import type { AnyBulkWriteOperation } from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError, readJson } from "@/lib/api";
import { employeeFieldScope } from "@/lib/employee-scope";
import { istDate } from "@/lib/attendance";
import { leaveDays } from "@/lib/leave";
import { holidaySet } from "@/lib/leave-balance";
import Attendance, { type IAttendance } from "@/models/Attendance";
import Leave, { type ILeave } from "@/models/Leave";

type RouteContext = { params: Promise<{ id: string; action: string }> };

// PUT /api/leaves/:id/approve | /reject   { remarks? }  — HR, or the employee's manager
// PUT /api/leaves/:id/cancel                            — the employee themselves
export async function PUT(request: Request, context: RouteContext) {
  const { id, action } = await context.params;
  if (action !== "approve" && action !== "reject" && action !== "cancel") {
    return jsonError("Not found", 404);
  }

  const auth = await authorize([action === "cancel" ? "leave.apply" : "leave.review"]);
  if (!auth.ok) return auth.response;

  try {
    if (!isValidObjectId(id)) return jsonError("Leave request not found", 404);
    const body = (await readJson(request)) as Record<string, unknown> | null;
    const remarks = typeof body?.remarks === "string" ? body.remarks.trim().slice(0, 500) : "";

    await connectDB();

    if (action === "cancel") return cancel(id, auth.user.employeeId);

    // Reviewers only see requests in their scope, and never their own
    const scope = await employeeFieldScope(auth.user);
    if (!scope) return jsonError("Leave request not found", 404);
    const filters: Record<string, unknown>[] = [{ _id: id }, scope];
    if (auth.user.employeeId) filters.push({ employee: { $ne: auth.user.employeeId } });
    if (!(await Leave.exists({ $and: filters }))) return jsonError("Leave request not found", 404);

    // Only a Pending request can be decided, and only once (safe against double clicks)
    const leave = await Leave.findOneAndUpdate(
      { _id: id, status: "Pending" },
      {
        $set: {
          status: action === "approve" ? "Approved" : "Rejected",
          reviewedBy: auth.user.id,
          remarks: remarks || undefined,
          reviewedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    ).lean();
    if (!leave) return jsonError("This request has already been decided or cancelled", 409);

    if (action === "approve") await markAttendanceAsLeave(leave);

    return NextResponse.json({
      success: true,
      message: action === "approve" ? "Leave approved" : "Leave rejected",
      leave,
    });
  } catch (error) {
    console.error(`Leave ${action} error:`, error);
    return jsonError("Failed to update leave request", 500);
  }
}

// Employees can cancel a Pending request, or an Approved one that has not started yet
async function cancel(id: string, employeeId: string | null) {
  if (!employeeId) return jsonError("Leave request not found", 404);

  const leave = await Leave.findOneAndUpdate(
    {
      _id: id,
      employee: employeeId,
      $or: [{ status: "Pending" }, { status: "Approved", startDate: { $gt: istDate() } }],
    },
    { $set: { status: "Cancelled" } },
    { returnDocument: "before" }
  ).lean();

  if (!leave) {
    const exists = await Leave.exists({ _id: id, employee: employeeId });
    return exists
      ? jsonError("Only pending leave, or approved leave that has not started, can be cancelled", 409)
      : jsonError("Leave request not found", 404);
  }

  // Undo the attendance days the approval created
  if (leave.status === "Approved") {
    await Attendance.deleteMany({
      employee: leave.employee,
      date: { $gte: leave.startDate, $lte: leave.endDate },
      status: "Leave",
      checkIn: { $exists: false },
    });
  }

  return NextResponse.json({ success: true, message: "Leave cancelled" });
}

// Each working day of the leave shows as "Leave" in attendance, unless the
// employee actually checked in that day.
async function markAttendanceAsLeave(leave: Pick<ILeave, "employee" | "startDate" | "endDate">) {
  const days = leaveDays(leave.startDate, leave.endDate, await holidaySet(leave.startDate, leave.endDate));
  if (days.length === 0) return;

  const existing = await Attendance.find({ employee: leave.employee, date: { $in: days } })
    .select("date checkIn")
    .lean();
  const byDate = new Map(existing.map((r) => [r.date, r]));

  const ops: AnyBulkWriteOperation<IAttendance>[] = [];
  for (const date of days) {
    const record = byDate.get(date);
    if (!record) {
      // upsert rather than insert: harmless if a check-in landed in the meantime
      ops.push({
        updateOne: {
          filter: { employee: leave.employee, date },
          update: { $setOnInsert: { status: "Leave" } },
          upsert: true,
        },
      });
    } else if (!record.checkIn) {
      ops.push({ updateOne: { filter: { _id: record._id }, update: { $set: { status: "Leave" } } } });
    }
  }

  if (ops.length > 0) await Attendance.bulkWrite(ops, { ordered: false });
}
