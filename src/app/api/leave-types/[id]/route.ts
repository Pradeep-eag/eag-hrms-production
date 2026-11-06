import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isDuplicateKeyError, isValidObjectId, jsonError, readJson } from "@/lib/api";
import { validateLeaveType } from "@/lib/leave";
import LeaveType from "@/models/LeaveType";

type RouteContext = { params: Promise<{ id: string }> };

// PUT /api/leave-types/:id  (types are deactivated, never deleted: old leaves point to them)
export async function PUT(request: Request, context: RouteContext) {
  const auth = await authorize(["leave.type.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Leave type not found", 404);

    const { data, error } = validateLeaveType(await readJson(request), true);
    if (error || !data) return jsonError(error ?? "Invalid input", 400);
    if (Object.keys(data).length === 0) return jsonError("Nothing to update", 400);

    await connectDB();
    const leaveType = await LeaveType.findByIdAndUpdate(
      id,
      { $set: data },
      { returnDocument: "after", runValidators: true }
    ).lean();
    if (!leaveType) return jsonError("Leave type not found", 404);

    return NextResponse.json({ success: true, message: "Leave type updated", leaveType });
  } catch (error) {
    if (isDuplicateKeyError(error)) return jsonError("A leave type with this name already exists", 409);
    console.error("Update leave type error:", error);
    return jsonError("Failed to update leave type", 500);
  }
}
