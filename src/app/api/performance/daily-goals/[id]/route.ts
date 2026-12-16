import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/session";
import { isValidObjectId, jsonError } from "@/lib/api";
import DailyGoal from "@/models/DailyGoal";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// PATCH /api/performance/daily-goals/[id]
// Marks an employee's own goal as completed.
export async function PATCH(
  _request: Request,
  context: RouteContext
) {
  const auth = await authorize(["performance.goal.submit.self"]);
  if (!auth.ok) return auth.response;

  if (!auth.user.employeeId) {
    return jsonError("Your login is not linked to an employee record", 400);
  }

  try {
    const { id } = await context.params;

    if (!isValidObjectId(id)) {
      return jsonError("Invalid goal ID", 400);
    }

    await connectDB();

    const goal = await DailyGoal.findOneAndUpdate(
      {
        _id: id,
        employee: auth.user.employeeId,
        status: { $ne: "Completed" },
      },
      {
        $set: {
          status: "Completed",
          completedAt: new Date(),
        },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    ).lean();

    if (!goal) {
      // Distinguish an already-completed goal from a goal that does not belong
      // to this employee or does not exist.
      const existingGoal = await DailyGoal.findOne({
        _id: id,
        employee: auth.user.employeeId,
      }).lean();

      if (!existingGoal) {
        return jsonError("Goal not found", 404);
      }

      return NextResponse.json({
        success: true,
        message: "This goal is already completed",
        goal: existingGoal,
      });
    }

    return NextResponse.json({
      success: true,
      message: "Goal marked as completed",
      goal,
    });
  } catch (error) {
    console.error("Complete daily goal error:", error);
    return jsonError("Failed to complete daily goal", 500);
  }
}