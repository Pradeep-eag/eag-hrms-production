import type { AnyBulkWriteOperation, QueryFilter } from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError, readJson } from "@/lib/api";
import { employeeFieldScope } from "@/lib/employee-scope";
import { istDate } from "@/lib/attendance";
import { approvalStageOf, leaveDays, leaveReviewAccess, rejectionReasonError } from "@/lib/leave";
import { isFinalReviewer } from "@/lib/leave-flow";
import { notifyLeaveDecision, notifyLeaveManagerApproved, sendAfterResponse } from "@/lib/leave-notify";
import { holidaySet } from "@/lib/leave-balance";
import Attendance, { type IAttendance } from "@/models/Attendance";
import Employee from "@/models/Employee";
import Leave, { type ILeave } from "@/models/Leave";

type RouteContext = { params: Promise<{ id: string; action: string }> };

// Two-step approval:
//   1. The employee's reporting manager approves or rejects (nobody else can).
//      Approved → the request moves to HR / Super Admin. Rejected → it ends here,
//      the employee is told the reason and nothing goes to HR or the Super Admin.
//   2. HR / Super Admin give the final approval, or reject with a reason.
//
// PUT /api/leaves/:id/approve | /reject   { remarks }  — remarks are required to reject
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

    // A rejection must say why: the employee is told the reason
    const reasonError = rejectionReasonError(action, remarks);
    if (reasonError) return jsonError(reasonError, 400);

    // Reviewers only see requests in their scope
    const scope = await employeeFieldScope(auth.user);
    if (!scope) return jsonError("Leave request not found", 404);
    const current = await Leave.findOne({ $and: [{ _id: id }, scope] })
      .select("employee status approvalStage")
      .lean();
    if (!current) return jsonError("Leave request not found", 404);

    // Only a Pending request can be decided, and only once
    if (current.status !== "Pending") return jsonError("This request has already been decided or cancelled", 409);

    // Who may decide depends on the stage. The reporting manager is read now, so
    // when HR changes an employee's manager the open requests follow the new one.
    const stage = approvalStageOf(current);
    const person = await Employee.findById(current.employee).select("reportingManager").lean();
    const access = leaveReviewAccess({
      stage,
      leaveEmployeeId: String(current.employee),
      reportingManagerId: person?.reportingManager ? String(person.reportingManager) : null,
      user: {
        employeeId: auth.user.employeeId,
        canReviewLeave: true,
        isFinalReviewer: isFinalReviewer(auth.user),
      },
    });
    if (!access.allowed) return jsonError(access.message, 403);

    const now = new Date();
    const atThisStage: QueryFilter<ILeave> =
      stage === "HR" ? { approvalStage: "HR" } : { approvalStage: { $in: ["MANAGER", null] } };

    // The manager's approval is not final: it moves the request on to HR / Super Admin
    const managerApproves = stage === "MANAGER" && action === "approve";

    // The stage is part of the filter so a double click, or two reviewers, decide it only once
    const leave = await Leave.findOneAndUpdate(
      { _id: id, status: "Pending", ...atThisStage },
      {
        $set: managerApproves
          ? {
              approvalStage: "HR",
              managerReviewedBy: auth.user.id,
              managerReviewedAt: now,
              managerRemarks: remarks || undefined,
            }
          : {
              status: action === "approve" ? "Approved" : "Rejected",
              reviewedBy: auth.user.id,
              remarks: remarks || undefined,
              reviewedAt: now,
            },
      },
      { returnDocument: "after" }
    ).lean();
    if (!leave) return jsonError("This request has already been decided or cancelled", 409);

    if (action === "approve" && !managerApproves) await markAttendanceAsLeave(leave);

    const decidedBy = auth.user.name;
    if (managerApproves) {
      sendAfterResponse("Leave manager-approval notification", () => notifyLeaveManagerApproved(leave._id, decidedBy));
    } else {
      sendAfterResponse("Leave decision notification", () =>
        notifyLeaveDecision(leave._id, {
          result: action === "approve" ? "Approved" : "Rejected",
          decidedBy,
          decidedByRole: stage === "MANAGER" ? "manager" : "HR / Admin",
        })
      );
    }

    const message = managerApproves
      ? "Leave approved. It has been sent to HR and the Super Admin for final approval"
      : action === "approve"
        ? "Leave approved"
        : "Leave rejected. The employee has been told the reason";

    return NextResponse.json({ success: true, message, leave });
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