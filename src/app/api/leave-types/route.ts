import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isDuplicateKeyError, jsonError, readJson } from "@/lib/api";
import { validateLeaveType } from "@/lib/leave";
import { validateRules } from "@/lib/leave-policy";
import LeaveType from "@/models/LeaveType";

// GET /api/leave-types?active=true  (everyone: needed to apply for leave)
export async function GET(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const activeOnly = new URL(request.url).searchParams.get("active") === "true";
    const leaveTypes = await LeaveType.find(activeOnly ? { isActive: true } : {}).sort({ name: 1 }).lean();
    return NextResponse.json({ success: true, leaveTypes });
  } catch (error) {
    console.error("Get leave types error:", error);
    return jsonError("Failed to fetch leave types", 500);
  }
}

// POST /api/leave-types  { name, annualQuota, description? }
export async function POST(request: Request) {
  const auth = await authorize(["leave.type.manage"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await readJson(request);
    const { data: base, error } = validateLeaveType(body);
    if (error || !base) return jsonError(error ?? "Invalid input", 400);
    // Policy rules (gender, service, limits, carry forward...), see lib/leave-policy.ts
    const rules = validateRules((body ?? {}) as Record<string, unknown>);
    if (rules.error || !rules.data) return jsonError(rules.error ?? "Invalid input", 400);
    const data = { ...base, ...rules.data };

    await connectDB();
    const leaveType = await LeaveType.create(data);
    return NextResponse.json({ success: true, message: "Leave type created", leaveType }, { status: 201 });
  } catch (error) {
    if (isDuplicateKeyError(error)) return jsonError("A leave type with this name already exists", 409);
    console.error("Create leave type error:", error);
    return jsonError("Failed to create leave type", 500);
  }
}
