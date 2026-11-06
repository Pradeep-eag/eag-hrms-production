import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError, readJson } from "@/lib/api";
import { employeeFieldScope } from "@/lib/employee-scope";
import Attendance from "@/models/Attendance";
import AttendanceCorrection from "@/models/AttendanceCorrection";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// PUT /api/attendance/corrections/:id  { action: "approve" | "reject", remarks? }
// Approving writes the requested times into that day's attendance record.
export async function PUT(request: Request, context: RouteContext) {
  const auth = await authorize(["attendance.correction.review"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Request not found", 404);

    const body = (await readJson(request)) as Record<string, unknown> | null;
    const action = body?.action;
    const remarks = typeof body?.remarks === "string" ? body.remarks.trim().slice(0, 500) : "";
    if (action !== "approve" && action !== "reject") return jsonError("Invalid action", 400);

    await connectDB();

    const scope = await employeeFieldScope(auth.user);
    if (!scope) return jsonError("Request not found", 404);

    const filters: Record<string, unknown>[] = [{ _id: id }, scope];
    if (auth.user.employeeId) filters.push({ employee: { $ne: auth.user.employeeId } });
    if (!(await AttendanceCorrection.exists({ $and: filters }))) {
      return jsonError("Request not found", 404);
    }

    // Only a Pending request can be decided, and only once (safe against double clicks)
    const correction = await AttendanceCorrection.findOneAndUpdate(
      { _id: id, status: "Pending" },
      {
        $set: {
          status: action === "approve" ? "Approved" : "Rejected",
          reviewedBy: auth.user.id,
          reviewRemarks: remarks || undefined,
          reviewedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    ).lean();

    if (!correction) return jsonError("This request has already been decided", 409);

    if (action === "approve") {
      // Requests made before requestedStatus existed are Present requests
      const status = correction.requestedStatus ?? "Present";
      const set: Record<string, unknown> = { status, correctedBy: auth.user.id };
      const unset: Record<string, 1> = {};
      if (status === "Present") {
        set.checkIn = correction.checkIn;
        if (correction.checkOut) set.checkOut = correction.checkOut;
        else unset.checkOut = 1;
      } else {
        // Absent / Leave days have no times
        unset.checkIn = 1;
        unset.checkOut = 1;
      }
      await Attendance.updateOne(
        { employee: correction.employee, date: correction.date },
        { $set: set, $unset: unset },
        { upsert: true }
      );
    }

    return NextResponse.json({
      success: true,
      message: action === "approve" ? "Request approved and attendance updated" : "Request rejected",
      correction,
    });
  } catch (error) {
    console.error("Review correction error:", error);
    return jsonError("Failed to update request", 500);
  }
}
