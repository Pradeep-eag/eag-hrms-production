import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isDuplicateKeyError, isValidObjectId, jsonError, readJson } from "@/lib/api";
import { validateLeaveType } from "@/lib/leave";
import { validateRules } from "@/lib/leave-policy";
import LeaveType from "@/models/LeaveType";

type RouteContext = { params: Promise<{ id: string }> };

// PUT /api/leave-types/:id  (types are deactivated, never deleted: old leaves point to them)
export async function PUT(request: Request, context: RouteContext) {
  const auth = await authorize(["leave.type.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Leave type not found", 404);

    const body = await readJson(request);
    const { data: base, error } = validateLeaveType(body, true);
    if (error || !base) return jsonError(error ?? "Invalid input", 400);
    // Policy rules (gender, service, limits, carry forward...), see lib/leave-policy.ts
    const rules = validateRules((body ?? {}) as Record<string, unknown>);
    if (rules.error || !rules.data) return jsonError(rules.error ?? "Invalid input", 400);
    const data = { ...base, ...rules.data };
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
