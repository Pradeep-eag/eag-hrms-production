import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError, readJson } from "@/lib/api";
import { employeeFieldScope } from "@/lib/employee-scope";
import DailyGoal from "@/models/DailyGoal";

type RouteContext = { params: Promise<{ id: string }> };

const MAX_REMARK = 500;

// PUT /api/performance/daily-goals/:id/remark  { remark }
// A manager's feedback on a team member's goal (spec 2.3). An empty remark
// removes it. Only goals within the reviewer's scope, and never their own.
export async function PUT(request: Request, context: RouteContext) {
  const auth = await authorize(["performance.goal.review"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) return jsonError("Goal not found", 404);

    const body = (await readJson(request)) as { remark?: unknown } | null;
    if (typeof body?.remark !== "string") return jsonError("Enter a remark", 400);
    const remark = body.remark.trim();
    if (remark.length > MAX_REMARK) {
      return jsonError(`A remark can be at most ${MAX_REMARK} characters`, 400);
    }

    await connectDB();
    const scope = await employeeFieldScope(auth.user);
    if (!scope) return jsonError("Goal not found", 404);

    const filter = {
      $and: [
        { _id: id },
        scope,
        // Nobody reviews their own goal
        ...(auth.user.employeeId ? [{ employee: { $ne: auth.user.employeeId } }] : []),
      ],
    };
    const update = remark
      ? { $set: { managerRemark: remark, remarkBy: auth.user.id, remarkAt: new Date() } }
      : { $unset: { managerRemark: 1, remarkBy: 1, remarkAt: 1 } };

    const goal = await DailyGoal.findOneAndUpdate(filter, update, { returnDocument: "after", runValidators: true })
      .populate("remarkBy", "name")
      .lean();
    // Same 404 for "missing" and "not in your team", so IDs cannot be probed
    if (!goal) return jsonError("Goal not found", 404);

    return NextResponse.json({
      success: true,
      message: remark ? "Remark saved. The employee can see it on their goal." : "Remark removed",
      goal,
    });
  } catch (error) {
    console.error("Goal remark error:", error);
    return jsonError("Failed to save remark", 500);
  }
}
